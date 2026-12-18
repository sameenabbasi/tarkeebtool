import Capacitor
import UIKit

// SwiftUI owns the window and delivers URLs through the modifiers in App.swift.
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    static func openURL(_ url: URL) {
        SceneDelegateProxy.shared.handle(openURL: url)
    }

    static func continueActivity(_ activity: NSUserActivity) {
        SceneDelegateProxy.shared.handle(userActivity: activity)
    }
}
