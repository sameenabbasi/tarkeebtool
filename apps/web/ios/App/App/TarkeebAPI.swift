import Foundation

final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

actor TarkeebAPI {
    static let shared = TarkeebAPI()
    static let origin = URL(string: "https://tarkeeb.nasirk.ca")!
    private var generation = 0
    private let cookie = SessionCookie(service: keychainService(for: testProtocol))

    static func keychainService(for testProtocol: String?) -> String {
        testProtocol ?? Bundle.main.bundleIdentifier!
    }

    #if DEBUG
    private static let testProtocol = ProcessInfo.processInfo.environment["TARKEEB_TEST_PROTOCOL"]
    #else
    private static let testProtocol: String? = nil
    #endif

    static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCache = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForRequest = 20
        config.timeoutIntervalForResource = 45
        #if DEBUG
        // Hosted XCTest must intercept even the very first request, before test setup runs.
        if let name = testProtocol {
            config.protocolClasses = [NSClassFromString(name) as! URLProtocol.Type]
        }
        #endif
        return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
    }()

    static func makeRequest(path: String, method: String, body: String?) -> URLRequest? {
        let address = origin.absoluteString + path
        guard ["GET", "POST", "PUT", "DELETE"].contains(method), method != "GET" || body == nil,
              path.hasPrefix("/api/"), !path.contains("//"),
              path.range(of: "%2[ef]", options: [.regularExpression, .caseInsensitive]) == nil,
              path.range(of: #"\A[A-Za-z0-9._~!$&'()*+,;=:@%/-]+\z"#, options: .regularExpression) != nil,
              let decoded = path.removingPercentEncoding,
              decoded.rangeOfCharacter(from: CharacterSet(charactersIn: "?#\\%").union(.controlCharacters)) == nil,
              !decoded.split(separator: "/").contains(where: { $0 == "." || $0 == ".." }),
              let url = URL(string: address), url.absoluteString == address else { return nil }
        var request = URLRequest(url: url)
        request.httpMethod = method
        if let body {
            request.httpBody = Data(body.utf8)
            request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        }
        return request
    }

    func send(_ input: URLRequest) async throws -> [String: Any] {
        var request = input
        let path = input.url?.path
        let logout = path == "/api/auth/logout"
        let signingIn = path == "/api/auth/login" || path == "/api/auth/signup"
        let sent = try cookie.header()
        request.setValue(sent, forHTTPHeaderField: "Cookie")
        if signingIn || logout { generation += 1 }
        if logout { try cookie.clear() }
        // The actor can service another request during the await. A late renewal (or login)
        // must never sign the learner back in or replace a newer learner's session.
        let started = generation
        let (data, response) = try await Self.session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        if !logout, started == generation, let field = http.value(forHTTPHeaderField: "Set-Cookie") {
            let current = try cookie.header()
            if signingIn || (sent != nil && current == sent) {
                try cookie.save(field, renewing: signingIn ? nil : sent)
                if signingIn { generation += 1 }
            }
        }
        return ["status": http.statusCode, "body": String(decoding: data, as: UTF8.self)]
    }
}
