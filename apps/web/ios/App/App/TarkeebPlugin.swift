import Capacitor
import Foundation

@objc(TarkeebPlugin)
final class TarkeebPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "TarkeebPlugin"
    let jsName = "Tarkeeb"
    let pluginMethods = [
        CAPPluginMethod(#selector(TarkeebPlugin.request(_:))),
        CAPPluginMethod(#selector(TarkeebPlugin.prepareExport(_:)))
    ]

    @objc func request(_ call: CAPPluginCall) {
        let body = call.getString("body")
        guard let path = call.getString("path"), let method = call.getString("method"),
              call.getValue("body") == nil || body != nil,
              let request = TarkeebAPI.makeRequest(path: path, method: method, body: body) else {
            return call.reject("Invalid request")
        }
        Task {
            do {
                let response = try await TarkeebAPI.shared.send(request)
                call.resolve(response)
            } catch {
                call.reject("Request failed")
            }
        }
    }

    @objc func prepareExport(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let text = call.getString("text"),
              name.range(of: #"\A[A-Za-z0-9_-][A-Za-z0-9._-]*\.(json|svg|txt)\z"#, options: .regularExpression) != nil else {
            return call.reject("Invalid export")
        }
        do {
            let directory = URL.cachesDirectory.appendingPathComponent("exports", isDirectory: true)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let file = directory.appendingPathComponent(name)
            try Data(text.utf8).write(to: file, options: .atomic)
            call.resolve(["uri": file.absoluteString])
        } catch {
            call.reject("Export failed")
        }
    }
}
