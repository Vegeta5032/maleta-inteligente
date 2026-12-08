import SwiftUI
import WidgetKit

struct PesoEntry: TimelineEntry {
    let date: Date
    let kg: Double?
    let measuredAt: Date?
    let referenceKg: Double?
    var isPreview = false
}

struct PesoProvider: TimelineProvider {
    private var current: PesoEntry {
        let store = UserDefaults(suiteName: "group.com.mandoesp32.control")
        let sample = store?.dictionary(forKey: "peso")
        let ref = store?.object(forKey: "referenceKg") as? Double
        return PesoEntry(date: .now, kg: sample?["kg"] as? Double,
                         measuredAt: sample?["date"] as? Date,
                         referenceKg: ref)
    }

    func placeholder(in context: Context) -> PesoEntry {
        PesoEntry(date: .now, kg: 6.40, measuredAt: .now, referenceKg: 6.40)
    }

    func getSnapshot(in context: Context, completion: @escaping (PesoEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : current)
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PesoEntry>) -> Void) {
        #if DEBUG
        let store = UserDefaults(suiteName: "group.com.mandoesp32.control")
        if let expiration = store?.object(forKey: "pesoPreviewExpires") as? Date, expiration > .now {
            let preview = PesoEntry(date: .now, kg: 6.36, measuredAt: nil, referenceKg: 6.40, isPreview: true)
            let real = current
            let restored = PesoEntry(date: expiration, kg: real.kg, measuredAt: real.measuredAt, referenceKg: real.referenceKg)
            completion(Timeline(entries: [preview, restored], policy: .atEnd))
            return
        }
        #endif
        completion(Timeline(entries: [current], policy: .never))
    }
}

struct PesoTile: View {
    @Environment(\.widgetRenderingMode) private var rendering
    @Environment(\.colorScheme) private var scheme
    @Environment(\.widgetFamily) private var family
    let entry: PesoEntry

    private let brandRed = Color(red: 0.82, green: 0.13, blue: 0.22)

    private var reading: String {
        entry.kg?.formatted(.number.precision(.fractionLength(2))) ?? "—"
    }

    private var loadInfo: (label: String, color: Color)? {
        guard let kg = entry.kg else { return nil }
        if kg < 5.0 { return ("Ligera", Color(red: 0.14, green: 0.62, blue: 0.36)) }
        if kg < 8.0 { return ("Moderada", Color(red: 0.86, green: 0.56, blue: 0.10)) }
        return ("Pesada", brandRed)
    }

    private func formatGrams(_ grams: Int) -> String {
        if grams >= 1000 {
            let kg = Double(grams) / 1000.0
            return "\(kg.formatted(.number.precision(.fractionLength(2)))) kg"
        }
        return "\(grams.formatted()) g"
    }

    private var isStale: Bool {
        guard let date = entry.measuredAt, !entry.isPreview else { return false }
        return Date.now.timeIntervalSince(date) > 1800
    }

    private var referenceStatus: (text: String, alert: Bool)? {
        guard let kg = entry.kg, let ref = entry.referenceKg else { return nil }
        if isStale {
            return ("Lectura antigua", false)
        }
        let deltaGrams = Int(((kg - ref) * 1000.0).rounded())
        if deltaGrams <= -40 {
            return ("−\(formatGrams(-deltaGrams)) vs ref.", true)
        }
        if deltaGrams >= 40 {
            return ("+\(formatGrams(deltaGrams)) vs ref.", false)
        }
        let refText = ref.formatted(.number.precision(.fractionLength(2)))
        return ("OK · Ref. \(refText) kg", false)
    }

    var body: some View {
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Label("Mochila", systemImage: "backpack")
                    .font(.caption.weight(.semibold))
                if let load = loadInfo {
                    Text("\(reading) kg · \(load.label)")
                        .font(.headline).monospacedDigit().lineLimit(1)
                } else {
                    Text("\(reading) kg").font(.headline).monospacedDigit()
                }
                if let ref = referenceStatus {
                    Text(ref.text).font(.caption2).lineLimit(1)
                } else {
                    Text(entry.isPreview ? "Peso simulado" : "Última lectura")
                        .font(.caption2).foregroundStyle(.secondary)
                }
            }
            .containerBackground(for: .widget) { Color.clear }

        case .systemMedium:
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Label("Mochila", systemImage: "backpack")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(rendering == .fullColor ? brandRed : .primary)
                        .widgetAccentable()
                    Spacer(minLength: 2)
                    Text("\(reading) kg")
                        .font(.system(size: 34, weight: .semibold))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
                    if entry.isPreview {
                        Text("Peso simulado").font(.caption2).foregroundStyle(.secondary)
                    } else if let date = entry.measuredAt, entry.kg != nil {
                        Text(date, style: .relative).font(.caption2).foregroundStyle(.secondary)
                    } else {
                        Text("Abre Mochila para pesar").font(.caption2).foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                Rectangle()
                    .fill(Color.secondary.opacity(0.2))
                    .frame(width: 1)
                    .padding(.vertical, 4)

                VStack(alignment: .leading, spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("CARGA")
                            .font(.system(size: 9, weight: .semibold))
                            .foregroundStyle(.secondary)
                        if let load = loadInfo {
                            Text(load.label)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(rendering == .fullColor ? load.color : .primary)
                                .widgetAccentable()
                        } else {
                            Text("Sin lectura").font(.subheadline).foregroundStyle(.secondary)
                        }
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        Text("REFERENCIA")
                            .font(.system(size: 9, weight: .semibold))
                            .foregroundStyle(.secondary)
                        if let ref = referenceStatus {
                            Text(ref.text)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(rendering == .fullColor && ref.alert ? brandRed : .primary)
                                .lineLimit(2)
                        } else {
                            Text("Sin referencia")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .containerBackground(for: .widget) {
                widgetBackground
            }

        default:
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 4) {
                    Label("Mochila", systemImage: "backpack")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(rendering == .fullColor ? brandRed : .primary)
                        .widgetAccentable()
                    Spacer(minLength: 2)
                    if let load = loadInfo {
                        Text(load.label)
                            .font(.system(size: 10, weight: .semibold))
                            .foregroundStyle(rendering == .fullColor ? load.color : .secondary)
                    }
                }
                Spacer(minLength: 2)
                Text("\(reading) kg")
                    .font(.system(size: 32, weight: .semibold))
                    .monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                if let ref = referenceStatus {
                    Text(ref.text)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(rendering == .fullColor && ref.alert ? brandRed : .secondary)
                        .lineLimit(1)
                } else if entry.isPreview {
                    Text("Peso simulado").font(.caption2).foregroundStyle(.secondary)
                } else if let date = entry.measuredAt, entry.kg != nil {
                    Text(date, style: .relative).font(.caption2).foregroundStyle(.secondary)
                } else {
                    Text("Abre Mochila para pesar").font(.caption2).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .containerBackground(for: .widget) {
                widgetBackground
            }
        }
    }

    @ViewBuilder
    private var widgetBackground: some View {
        if rendering == .fullColor {
            scheme == .dark ? Color(red: 0.09, green: 0.09, blue: 0.11) : Color.white
        } else {
            Color.clear
        }
    }
}

@main
struct PesoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PesoMochila", provider: PesoProvider()) { PesoTile(entry: $0) }
            .configurationDisplayName("Peso de Mochila")
            .description("Consulta el peso, estado de carga y diferencia contra tu referencia.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}
