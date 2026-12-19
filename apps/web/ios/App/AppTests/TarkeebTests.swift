import Security
import UIKit
import XCTest
import WebKit
@testable import App

// Installed by the scheme before the bundled web app makes its first /auth/me request.
@objc(TarkeebTestProtocol)
final class TarkeebTestProtocol: URLProtocol {
    static func cookie(days: Int) -> String {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(secondsFromGMT: 0)
        format.dateFormat = "EEE, dd MMM yyyy HH:mm:ss 'GMT'"
        let expires = format.string(from: Date(timeIntervalSinceNow: Double(days) * 86400))
        return "tarkeeb_session=example; Path=/; Expires=\(expires); HttpOnly; Secure; SameSite=Lax"
    }
    static var holdRenewal: ((TarkeebTestProtocol) -> Void)?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let url = request.url!
        XCTAssertEqual(url.scheme, "https")
        XCTAssertEqual(url.host, "tarkeeb.nasirk.ca")
        XCTAssertNil(url.port)
        XCTAssertNil(url.query)
        XCTAssertNil(url.fragment)
        XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
        let cookie = request.value(forHTTPHeaderField: "Cookie")
        switch url.path {
        case "/api/auth/me":
            respond(200, #"{"user":null}"#)
        case "/api/auth/login", "/api/auth/signup":
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json; charset=utf-8")
            respond(201, "مرحبا", cookie: Self.cookie(days: 1))
        case "/api/renew":
            XCTAssertEqual(cookie, "tarkeeb_session=example")
            respond(200, "renewed", cookie: Self.cookie(days: 30))
        case "/api/switch":
            XCTAssertEqual(cookie, "tarkeeb_session=example")
            respond(200, "replaced?", cookie: Self.cookie(days: 30).replacingOccurrences(of: "=example;", with: "=another;"))
        case "/api/slow":
            XCTAssertEqual(cookie, "tarkeeb_session=example")
            Self.holdRenewal!(self)
        case "/api/auth/logout":
            XCTAssertEqual(cookie, "tarkeeb_session=example")
            client!.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        case "/api/signed-out":
            XCTAssertNil(cookie)
            respond(401, "not JSON", cookie: "other=unrelated")
        case "/api/delete":
            XCTAssertEqual(request.httpMethod, "DELETE")
            respond(204, "")
        case "/api/non-http":
            client!.urlProtocol(self, didReceive: URLResponse(url: url, mimeType: nil, expectedContentLength: 0,
                                                            textEncodingName: nil), cacheStoragePolicy: .notAllowed)
            client!.urlProtocolDidFinishLoading(self)
        default:
            XCTFail("Unexpected network request: \(url.path)")
            respond(500, "")
        }
    }

    func respond(_ status: Int, _ text: String, cookie: String? = nil) {
        var fields = ["X-Private": "hidden"]
        fields["Set-Cookie"] = cookie
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: fields)!
        client!.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client!.urlProtocol(self, didLoad: Data(text.utf8))
        client!.urlProtocolDidFinishLoading(self)
    }
}

final class TarkeebTests: XCTestCase {
    @MainActor private func findWebView(_ view: UIView) -> WKWebView? {
        if let webView = view as? WKWebView { return webView }
        for child in view.subviews {
            if let webView = findWebView(child) { return webView }
        }
        return nil
    }

    @MainActor private func launchedApp() async throws -> WKWebView {
        for _ in 0..<200 {
            let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            for window in scenes.flatMap(\.windows) {
                if let webView = findWebView(window),
                   let ready = try? await webView.evaluateJavaScript("!!document.querySelector('input[type=password]')"),
                   ready as? Bool == true { return webView }
            }
            try await Task.sleep(for: .milliseconds(100))
        }
        throw LaunchFailure.webViewDidNotShowSignIn
    }

    private enum LaunchFailure: Error { case webViewDidNotShowSignIn }

    @MainActor private func invoke(_ webView: WKWebView, _ method: String, _ options: [String: Any]) async throws -> [String: Any] {
        let result = try await webView.callAsyncJavaScript("""
            try { return await window.Capacitor.Plugins.Tarkeeb[method](options); }
            catch (error) { return { rejected: error.message }; }
            """, arguments: ["method": method, "options": options], in: nil, contentWorld: .page)
        return try XCTUnwrap(result as? [String: Any])
    }

    @MainActor func testHostedLaunchAndRegistration() async throws {
        let webView = try await launchedApp()
        XCTAssertEqual(webView.url?.scheme, "capacitor")
        let names = try await webView.evaluateJavaScript("Capacitor.PluginHeaders.map(h => h.name)")
        let plugins = try XCTUnwrap(names as? [String])
        for plugin in ["App", "Share", "Tarkeeb"] { XCTAssertTrue(plugins.contains(plugin)) }
        for plugin in ["CapacitorCookies", "CapacitorHttp"] { XCTAssertFalse(plugins.contains(plugin)) }
        let mask = AppDelegate().application(.shared, supportedInterfaceOrientationsFor: webView.window)
        XCTAssertTrue(mask.contains(.portrait))
        let url = URL(string: "tarkeeb://example")!
        let readURL = "return (await Capacitor.nativePromise('App', 'getLaunchUrl', {})).url;"
        SceneDelegate.openURL(url)
        let opened = try await webView.callAsyncJavaScript(readURL, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(opened as? String, url.absoluteString)
        let activity = NSUserActivity(activityType: NSUserActivityTypeBrowsingWeb)
        activity.webpageURL = URL(string: "https://example.invalid/")
        SceneDelegate.continueActivity(activity)
        let continued = try await webView.callAsyncJavaScript(readURL, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(continued as? String, activity.webpageURL?.absoluteString)
    }

    @MainActor func testRequestsPersistRenewAndLogOutOfflineEvenWithLateRenewal() async throws {
        let webView = try await launchedApp()
        let store = SessionCookie(service: "TarkeebTestProtocol")
        try store.clear()
        defer { try? store.clear() }
        for path in ["/api/auth/login", "/api/auth/signup"] {
            let reply = try await invoke(webView, "request", ["method": "POST", "path": path, "body": "{}"])
            XCTAssertEqual(Set(reply.keys), ["status", "body"])
            XCTAssertEqual(reply["status"] as? Int, 201)
            XCTAssertEqual(reply["body"] as? String, "مرحبا")
        }
        let later = Date(timeIntervalSinceNow: 2 * 86400)
        XCTAssertNil(try store.header(now: later))
        _ = try await invoke(webView, "request", ["method": "GET", "path": "/api/renew"])
        XCTAssertEqual(try store.header(now: later), "tarkeeb_session=example")

        _ = try await invoke(webView, "request", ["method": "GET", "path": "/api/switch"])
        XCTAssertEqual(try store.header(), "tarkeeb_session=example")

        let started = expectation(description: "renewal in flight")
        var held: TarkeebTestProtocol?
        TarkeebTestProtocol.holdRenewal = { held = $0; started.fulfill() }
        defer { TarkeebTestProtocol.holdRenewal = nil }
        let slow = Task { try await invoke(webView, "request", ["method": "GET", "path": "/api/slow"]) }
        await fulfillment(of: [started], timeout: 5)
        let logout = try await invoke(webView, "request", ["method": "POST", "path": "/api/auth/logout"])
        XCTAssertEqual(logout as? [String: String], ["rejected": "Request failed"])
        XCTAssertNil(try store.header())
        try XCTUnwrap(held).respond(200, "late", cookie: TarkeebTestProtocol.cookie(days: 30))
        _ = try await slow.value
        let error = try await invoke(webView, "request", ["method": "GET", "path": "/api/signed-out"])
        XCTAssertEqual(Set(error.keys), ["status", "body"])
        XCTAssertEqual(error["status"] as? Int, 401)
        XCTAssertEqual(error["body"] as? String, "not JSON")
        XCTAssertNil(try store.header())
    }

    @MainActor func testOnlyValidAPIRequestsReachTransport() async throws {
        let webView = try await launchedApp()
        let paths = ["", "//attacker.invalid/api/a", "https://attacker.invalid/api/a", "/api", "/other", "/api/.",
                     "/api/../a", "/api/a%2Fb", "/api//x", "/api/x%2F..%2Fz", "/api/%2e", "/api/%2E/a", "/api/%252e", "/api/\\a", "/api/%5C",
                     "/api/a?b", "/api/#a", "/api/%00", "/api/%FF", "/api/a b", "/api/%", "/api/%1g"]
        let invalid: [[String: Any]] = [[:], ["method": "get", "path": "/api/x"], ["method": "PATCH", "path": "/api/x"],
                                        ["method": "POST", "path": "/api/x", "body": 2], ["method": "GET", "path": "/api/x", "body": "x"]]
        for options in invalid + paths.map({ ["method": "GET", "path": $0] }) {
            let reply = try await invoke(webView, "request", options)
            XCTAssertEqual(reply["rejected"] as? String, "Invalid request", "\(options)")
        }
        let empty = try await invoke(webView, "request", ["method": "DELETE", "path": "/api/delete"])
        XCTAssertEqual(empty["status"] as? Int, 204)
        XCTAssertEqual(empty["body"] as? String, "")
        let invalidResponse = try await invoke(webView, "request", ["method": "GET", "path": "/api/non-http"])
        XCTAssertEqual(invalidResponse["rejected"] as? String, "Request failed")
    }

    @MainActor func testUTF8ExportsAreConfinedToCache() async throws {
        let webView = try await launchedApp()
        for ext in ["txt", "svg", "json"] {
            let name = "A_1-\(UUID()).v1.\(ext)"
            let reply = try await invoke(webView, "prepareExport", ["name": name, "text": "تَرْكِيب\n"])
            let file = try XCTUnwrap((reply["uri"] as? String).flatMap(URL.init(string:)))
            let expected = URL.cachesDirectory.appendingPathComponent("exports").appendingPathComponent(name)
            XCTAssertEqual(file, expected)
            defer { try? FileManager.default.removeItem(at: expected) }
            XCTAssertEqual(try Data(contentsOf: expected), Data("تَرْكِيب\n".utf8))
        }
        for name in [".txt", "../a.txt", "/a.json", "a\\b.svg", "a%2Fb.svg", "a b.txt", "x.txt\n", "a.html", "x.json.js"] {
            let reply = try await invoke(webView, "prepareExport", ["name": name, "text": ""])
            XCTAssertNotNil(reply["rejected"])
        }
        let tooLong = String(repeating: "a", count: 300) + ".txt"
        let failed = try await invoke(webView, "prepareExport", ["name": tooLong, "text": ""])
        XCTAssertEqual(failed["rejected"] as? String, "Export failed")
    }

    func testJSONAndRedirectPolicy() throws {
        let request = try XCTUnwrap(TarkeebAPI.makeRequest(path: "/api/notes/a%3Ab", method: "PUT", body: "\"ن\""))
        XCTAssertEqual(request.url?.absoluteString, "https://tarkeeb.nasirk.ca/api/notes/a%3Ab")
        XCTAssertEqual(request.httpBody, Data("\"ن\"".utf8))
        let session = TarkeebAPI.session
        XCTAssertNil(session.configuration.httpCookieStorage)
        XCTAssertNil(session.configuration.urlCache)
        XCTAssertLessThanOrEqual(session.configuration.timeoutIntervalForResource, 60)
        let delegate = try XCTUnwrap(session.delegate as? NoRedirects)
        let response = HTTPURLResponse(url: request.url!, statusCode: 307, httpVersion: nil, headerFields: nil)!
        let task = session.dataTask(with: request)
        var handled = false
        delegate.urlSession(session, task: task, willPerformHTTPRedirection: response,
                            newRequest: URLRequest(url: URL(string: "https://example.invalid")!)) { next in
            XCTAssertNil(next)
            handled = true
        }
        XCTAssertTrue(handled)
    }

    func testHostedTestsDoNotShareTheInstalledAppsKeychain() {
        XCTAssertEqual(TarkeebAPI.keychainService(for: nil), "ca.nasirk.tarkeeb")
        XCTAssertEqual(TarkeebAPI.keychainService(for: "TarkeebTestProtocol"), "TarkeebTestProtocol")
    }

    func testSessionStorageOnlyAcceptsTheAPICookie() throws {
        let store = SessionCookie(service: UUID().uuidString)
        defer { try? store.clear() }
        let cookie = TarkeebTestProtocol.cookie(days: 30)
        try store.save(cookie)
        XCTAssertEqual(try store.header(), "tarkeeb_session=example")
        try store.save("tarkeeb_session=; Max-Age=0; Path=/")
        XCTAssertNil(try store.header())
        for unsafe in [cookie.replacingOccurrences(of: "Secure", with: ""), cookie.replacingOccurrences(of: "HttpOnly", with: ""),
                       cookie.replacingOccurrences(of: "SameSite=Lax", with: "SameSite=None"),
                       TarkeebTestProtocol.cookie(days: -1), cookie + "; Domain=example.invalid", "other=unrelated"] {
            try store.save(unsafe)
            XCTAssertNil(try store.header())
        }
        XCTAssertThrowsError(try SessionCookie.check(errSecInteractionNotAllowed))
    }
}
