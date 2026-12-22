import UIKit
import UniformTypeIdentifiers

/// Binder in the Share button of other apps.
///
/// It leaves what is shared in the App Group's `shared/` folder, a PDF or EPUB as a file and a
/// link or text in `shared.plist`, and opens Binder, which shows Save to Binder
/// (`gen/apple/Sources/binder/SharedInbox.mm`). Nothing is sent from here.
class ShareViewController: UIViewController {
  private static let group = "group.com.dwarsbit.binder"
  private static let files: [UTType] = [.pdf, .epub]
  /// Petrol teal, Binder's tint.
  private let tint = UIColor(red: 0x0F / 255, green: 0x5B / 255, blue: 0x62 / 255, alpha: 1)

  private let spinner = UIActivityIndicatorView(style: .large)

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    spinner.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(spinner)
    NSLayoutConstraint.activate([
      spinner.centerXAnchor.constraint(equalTo: view.centerXAnchor),
      spinner.centerYAnchor.constraint(equalTo: view.centerYAnchor),
    ])
    spinner.startAnimating()
  }

  private var started = false

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    if started { return }
    started = true
    Task { @MainActor in
      guard await keepShared() else {
        say(
          "Binder can't save this", "Share a web page, a link, a PDF or an EPUB.")
        return
      }
      if await openBinder() {
        extensionContext?.completeRequest(returningItems: nil)
      } else {
        say(
          "Open Binder to save this",
          "It's ready in Binder. Open the app to choose the binder it goes in.")
      }
    }
  }

  // MARK: What is shared

  /// Leaves the share for the app; false when there is nothing in it that Binder takes.
  private func keepShared() async -> Bool {
    guard let items = extensionContext?.inputItems as? [NSExtensionItem],
      let item = items.first,
      let container = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: Self.group)
    else { return false }
    // Safari shares a PDF as two items: the file, and its link.
    let parts = items.flatMap { $0.attachments ?? [] }
    let inbox = container.appendingPathComponent("shared", isDirectory: true)
    // Only the latest share waits: older ones go.
    try? FileManager.default.removeItem(at: inbox)
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)

    var shared: [String: String] = [:]
    if let (part, type) = file(in: parts) {
      guard let name = await copy(part, type, to: inbox) else { return false }
      shared = ["file": name, "type": type.preferredMIMEType ?? ""]
    } else if let text = await text(of: item, parts) {
      shared = ["text": text]
    } else {
      return false
    }
    let note = inbox.appendingPathComponent("shared.plist")
    return (shared as NSDictionary).write(to: note, atomically: true)
  }

  private func file(in parts: [NSItemProvider]) -> (NSItemProvider, UTType)? {
    for type in Self.files {
      if let part = parts.first(where: {
        $0.hasItemConformingToTypeIdentifier(type.identifier)
      }) {
        return (part, type)
      }
    }
    return nil
  }

  /// Copies a file to the inbox; its name there, with the extension that says what it is.
  private func copy(_ part: NSItemProvider, _ type: UTType, to inbox: URL) async -> String? {
    let ending = type.preferredFilenameExtension ?? "pdf"
    let suggested = part.suggestedName
    return await withCheckedContinuation { done in
      part.loadFileRepresentation(forTypeIdentifier: type.identifier) { file, _ in
        guard let file else {
          done.resume(returning: nil)
          return
        }
        // The copy is gone when this returns, so it is copied here.
        let given = (suggested ?? file.lastPathComponent)
          .replacingOccurrences(of: "/", with: "_")
        let bare = given.lowercased().hasSuffix("." + ending) ? String(given.dropLast(ending.count + 1)) : given
        let name = (bare.isEmpty ? "shared" : String(bare.prefix(60))) + "." + ending
        do {
          try FileManager.default.copyItem(at: file, to: inbox.appendingPathComponent(name))
          done.resume(returning: name)
        } catch {
          done.resume(returning: nil)
        }
      }
    }
  }

  /// A web page's link or the text, with the page's title before it where the app gave one.
  private func text(of item: NSExtensionItem, _ parts: [NSItemProvider]) async -> String? {
    var link: String?
    var text: String?
    for part in parts {
      if link == nil, part.hasItemConformingToTypeIdentifier(UTType.url.identifier),
        let url = try? await part.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL,
        !url.isFileURL
      {
        link = url.absoluteString
      } else if text == nil, part.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
        let found = try? await part.loadItem(forTypeIdentifier: UTType.plainText.identifier)
        text = found as? String
      }
    }
    let title = item.attributedTitle?.string ?? item.attributedContentText?.string
    let lines = [title ?? (link == nil ? nil : text), link ?? text]
      .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty }
    guard let last = lines.last else { return nil }
    return lines.count > 1 && !last.contains(lines[0]) ? lines.joined(separator: "\n") : last
  }

  // MARK: Binder

  /// Brings Binder to the front, where the share waits. iOS has no other way to open an app from
  /// a share extension; where it refuses, the person opens Binder themselves.
  private func openBinder() async -> Bool {
    guard let address = URL(string: "com.dwarsbit.binder:/shared") else { return false }
    var responder: UIResponder? = self
    while let current = responder {
      if let app = current as? UIApplication { return await app.open(address) }
      responder = current.next
    }
    return false
  }

  private func say(_ title: String, _ words: String) {
    spinner.removeFromSuperview()
    let heading = UILabel()
    heading.text = title
    heading.font = .preferredFont(forTextStyle: .title3).bold
    let body = UILabel()
    body.text = words
    body.font = .preferredFont(forTextStyle: .body)
    body.textColor = .secondaryLabel
    for label in [heading, body] {
      label.numberOfLines = 0
      label.textAlignment = .center
      label.adjustsFontForContentSizeCategory = true
    }
    var look = UIButton.Configuration.filled()
    look.title = "Done"
    look.baseBackgroundColor = tint
    look.buttonSize = .large
    let button = UIButton(
      configuration: look,
      primaryAction: UIAction { [weak self] _ in
        self?.extensionContext?.completeRequest(returningItems: nil)
      })

    let stack = UIStackView(arrangedSubviews: [heading, body, button])
    stack.axis = .vertical
    stack.spacing = 12
    stack.setCustomSpacing(24, after: body)
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor, constant: 12),
      stack.trailingAnchor.constraint(
        equalTo: view.layoutMarginsGuide.trailingAnchor, constant: -12),
      stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
    ])
    UIAccessibility.post(notification: .screenChanged, argument: heading)
  }
}

extension UIFont {
  fileprivate var bold: UIFont {
    fontDescriptor.withSymbolicTraits(.traitBold).map { UIFont(descriptor: $0, size: 0) } ?? self
  }
}
