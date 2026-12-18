import Foundation
import Security

// Keep the session out of both HTTPCookieStorage.shared and the WebView's file proxy.
struct SessionCookie {
    private static let name = "tarkeeb_session"
    private let query: [String: Any]

    init(service: String) {
        query = [kSecClass as String: kSecClassGenericPassword,
                 kSecAttrService as String: service, kSecAttrAccount as String: Self.name]
    }

    static func check(_ status: OSStatus) throws {
        if status != errSecSuccess && status != errSecItemNotFound {
            throw NSError(domain: NSOSStatusErrorDomain, code: Int(status))
        }
    }

    func clear() throws {
        try Self.check(SecItemDelete(query as CFDictionary))
    }

    func save(_ field: String, renewing sent: String? = nil) throws {
        guard field.hasPrefix(Self.name + "=") else { return }
        if field.hasPrefix(Self.name + "=;") { return try clear() }
        guard let header = Self.parse(field, now: Date()), sent == nil || header == sent else { return }
        try clear()
        var item = query
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        item[kSecValueData as String] = Data(field.utf8)
        try Self.check(SecItemAdd(item as CFDictionary, nil))
    }

    func header(now: Date = Date()) throws -> String? {
        var search = query
        search[kSecReturnData as String] = true
        var value: CFTypeRef?
        try Self.check(SecItemCopyMatching(search as CFDictionary, &value))
        guard let data = value as? Data else { return nil }
        return Self.parse(String(decoding: data, as: UTF8.self), now: now)
    }

    private static func parse(_ field: String, now: Date) -> String? {
        let origin = TarkeebAPI.origin
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: ["Set-Cookie": field], for: origin)
        guard let cookie = cookies.first, cookie.name == name, !cookie.value.isEmpty,
              cookie.isHTTPOnly, cookie.isSecure, cookie.sameSitePolicy == .sameSiteLax,
              cookie.domain == origin.host, cookie.path == "/",
              let expires = cookie.expiresDate, expires > now else { return nil }
        return "\(name)=\(cookie.value)"
    }
}
