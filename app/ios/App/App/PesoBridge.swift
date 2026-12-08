import Capacitor
import UIKit
import UserNotifications
import WidgetKit

final class MochilaViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        let adaptiveBg = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(red: 11/255, green: 11/255, blue: 14/255, alpha: 1)
                : UIColor(red: 245/255, green: 245/255, blue: 247/255, alpha: 1)
        }
        view.backgroundColor = adaptiveBg
        webView?.isOpaque = false
        webView?.backgroundColor = adaptiveBg
        webView?.scrollView.backgroundColor = adaptiveBg
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PesoBridge())
    }
}

@objc(PesoBridge)
final class PesoBridge: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PesoBridge"
    let jsName = "PesoBridge"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveWeight", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveReference", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authorizeAlerts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "notifyDrop", returnType: CAPPluginReturnPromise)
    ]
    static let dropCategory = "MOCHILA_WEIGHT_DROP"

    static func registerNotificationCategory() {
        let category = UNNotificationCategory(identifier: dropCategory, actions: [],
                                              intentIdentifiers: [], options: [.allowInCarPlay])
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    private let notifications = UNUserNotificationCenter.current()
    private var lastRefresh = Date.distantPast

    @objc func saveWeight(_ call: CAPPluginCall) {
        guard let kg = call.getDouble("kg"), kg.isFinite, (0...200).contains(kg) else {
            call.reject("Lectura inválida")
            return
        }

        DispatchQueue.main.async {
            let now = Date()
            guard let store = UserDefaults(suiteName: "group.com.mandoesp32.control") else {
                call.reject("El grupo de aplicaciones no está disponible")
                return
            }
            store.set(["kg": kg, "date": now], forKey: "peso")
            if let ref = call.getDouble("referenceKg"), ref.isFinite, (0...200).contains(ref) {
                store.set(ref, forKey: "referenceKg")
            }
            if now.timeIntervalSince(self.lastRefresh) >= 30 {
                self.lastRefresh = now
                WidgetCenter.shared.reloadTimelines(ofKind: "PesoMochila")
            }
            call.resolve()
        }
    }

    @objc func saveReference(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let store = UserDefaults(suiteName: "group.com.mandoesp32.control") else {
                call.reject("El grupo de aplicaciones no está disponible")
                return
            }
            if let kg = call.getDouble("kg"), kg.isFinite, (0...200).contains(kg) {
                store.set(kg, forKey: "referenceKg")
            } else {
                store.removeObject(forKey: "referenceKg")
            }
            WidgetCenter.shared.reloadTimelines(ofKind: "PesoMochila")
            call.resolve()
        }
    }

    @objc func authorizeAlerts(_ call: CAPPluginCall) {
        var options: UNAuthorizationOptions = [.alert, .sound]
        #if MOCHILA_CARPLAY_APPROVED
        options.insert(.carPlay)
        #endif
        notifications.requestAuthorization(options: options) { allowed, error in
            if let error { call.reject(error.localizedDescription) }
            else { call.resolve(["allowed": allowed]) }
        }
    }

    @objc func notifyDrop(_ call: CAPPluginCall) {
        guard let grams = call.getInt("grams"), (1...200_000).contains(grams) else {
            call.reject("Diferencia inválida")
            return
        }
        notifications.getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized else {
                call.reject("Activa las notificaciones de Mochila en Ajustes.")
                return
            }
            let content = UNMutableNotificationContent()
            let amount = grams >= 1000
                ? "\((Double(grams) / 1000.0).formatted(.number.precision(.fractionLength(2)))) kg"
                : "\(grams.formatted()) g"
            content.title = "¿Olvidaste algo?"
            content.body = "La mochila pesa \(amount) menos que tu referencia."
            content.categoryIdentifier = Self.dropCategory
            content.sound = .default
            self.notifications.add(UNNotificationRequest(identifier: "peso-mochila-bajo",
                                                          content: content, trigger: nil)) { error in
                if let error { call.reject(error.localizedDescription) }
                else { call.resolve() }
            }
        }
    }
}
