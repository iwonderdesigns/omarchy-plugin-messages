import QtQuick
import QtQuick.Controls as Controls
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Messages.js" as Messages

// The chat and mail apps with notifications waiting, as an icon and a count
// each, or one dim icon when there are none. It only reads the files Omarchy's
// notification service keeps, and remembers when each app was last looked at.
BarWidget {
  id: root
  moduleName: "iwonderdesigns.omarchy-plugin-messages"

  property string notificationsDir: Quickshell.env("HOME") + "/.local/state/omarchy/notifications"
  property string stateFile: Quickshell.env("HOME") + "/.local/state/iwonderdesigns.omarchy-plugin-messages.json"

  readonly property var appIds: setting("apps", ["teams", "thunderbird"])
  readonly property var apps: Messages.pick(appIds)
  readonly property bool countDismissed: setting("countDismissed", true) === true

  property var live: []
  property var history: []
  property var seenState: null
  readonly property var groups: Messages.groups(live, history, seenState, apps, countDismissed, Date.now() / 1000)
  readonly property int total: groups.reduce(function(sum, group) { return sum + group.count }, 0)

  property bool popupOpen: false
  property bool settingsOpen: false
  // open, close and opened let a key binding toggle the card:
  // omarchy-shell shell toggle iwonderdesigns.omarchy-plugin-messages
  readonly property bool opened: popupOpen
  function open() { popupOpen = true }
  function close() { popupOpen = false }
  onPopupOpenChanged: if (popupOpen) settingsOpen = false
  onTotalChanged: if (total === 0 && !settingsOpen) popupOpen = false

  function saveSetting(name, value) {
    if (!bar || !bar.shell || typeof bar.shell.updateEntryInline !== "function") return
    var next = {}
    for (var k in settings) next[k] = settings[k]
    next[name] = value
    bar.shell.updateEntryInline(moduleName, next)
  }

  function isPicked(id) {
    return apps.some(function(app) { return app.id.toLowerCase() === id.toLowerCase() })
  }

  function toggleApp(id) {
    var ids = apps.map(function(app) { return app.id })
    saveSetting("apps", isPicked(id)
      ? ids.filter(function(picked) { return picked.toLowerCase() !== id.toLowerCase() }) : ids.concat([id]))
  }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  function countText(count) {
    return count > 99 ? Commons.I18n.formatNumber(99) + "+" : Commons.I18n.formatNumber(count)
  }

  function timeText(ts) {
    var date = new Date(ts * 1000)
    var locale = Qt.locale(Commons.I18n.formatLocale)
    var time = date.toLocaleTimeString(locale, Locale.ShortFormat)
    return date.toDateString() === new Date().toDateString() ? time : date.toLocaleDateString(locale, "ddd") + " " + time
  }

  function markRead(ids) {
    if (!seenState || ids.length === 0) return
    seenState = Messages.marked(seenState, ids, Date.now() / 1000)
    stateView.setText(JSON.stringify(seenState) + "\n")
  }

  function markAllRead() { markRead(groups.map(function(group) { return group.id })) }

  // The app's window, else the app, else its site.
  function openApp(id) {
    close()
    var app = Messages.pick([id])[0]
    if (!app) return
    markRead([id])
    var windows = ToplevelManager.toplevels.values
    for (var i = 0; i < windows.length; i++) {
      if (Messages.appForWindow(windows[i].appId, windows[i].title, [app])) {
        windows[i].activate()
        return
      }
    }
    for (var d = 0; d < app.desktop.length; d++) {
      var entry = DesktopEntries.byId(app.desktop[d])
      if (entry) {
        entry.execute()
        return
      }
    }
    if (app.url) Qt.openUrlExternally(app.url)
  }

  // Being in an app's window reads it, unless you only passed through or have
  // walked away and left it focused.
  readonly property string focusedId: {
    var top = ToplevelManager.activeToplevel
    var app = top ? Messages.appForWindow(top.appId, top.title, apps) : null
    return app ? app.id : ""
  }

  IdleMonitor {
    id: idle
    timeout: 30
    respectInhibitors: false
  }

  Timer {
    interval: 1000
    repeat: true
    running: root.focusedId !== "" && !idle.isIdle
      && root.groups.some(function(group) { return group.id === root.focusedId })
    onTriggered: root.markRead([root.focusedId])
  }

  // A closing pop-up moves between these files in two writes, live first;
  // reading both a moment later keeps the count from blinking.
  Timer {
    id: reread
    interval: 150
    onTriggered: {
      liveView.reload()
      historyView.reload()
    }
  }

  FileView {
    id: liveView
    path: root.notificationsDir + "/live.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reread.restart()
    onLoaded: root.live = Messages.parseRows(text())
    onLoadFailed: root.live = []
  }

  FileView {
    id: historyView
    path: root.notificationsDir + "/history.json"
    watchChanges: true
    printErrors: false
    onFileChanged: reread.restart()
    onLoaded: root.history = Messages.parseRows(text())
    onLoadFailed: root.history = []
  }

  // Shared by the widget on every monitor. The first run starts from now.
  FileView {
    id: stateView
    path: root.stateFile
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.seenState = Messages.parseState(text()) || root.freshState()
    onLoadFailed: {
      root.seenState = root.freshState()
      setText(JSON.stringify(root.seenState) + "\n")
    }
  }

  function freshState() { return { baseline: Date.now() / 1000, seen: {} } }

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("../i18n") }

  WidgetButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    active: root.total > 0
    dimmed: root.total === 0
    text: root.total === 0 ? "󰍩" : root.groups.map(function(group) {
      return group.glyph + " " + root.countText(group.count)
    }).join(root.vertical ? "\n" : "  ")
    tooltipText: root.popupOpen ? "" : root.total === 0 ? strings.t("empty") : strings.tn("tooltip", root.total).arg(Commons.I18n.formatNumber(root.total))
    onPressed: function(mouseButton) {
      if (mouseButton === Qt.LeftButton) root.popupOpen = !root.popupOpen
      else root.markAllRead()
    }
  }

  component PlainText: Text {
    textFormat: Text.PlainText
    color: Commons.Color.popups.text
    font.family: Style.font.family
    font.pixelSize: Style.font.body
    elide: Text.ElideRight
    maximumLineCount: 1
  }

  // One switch in the settings view; the whole row is the target.
  component SwitchRow: Rectangle {
    id: row
    property string glyph: ""
    property string label: ""
    property bool checked: false
    signal clicked()
    width: parent ? parent.width : 0
    height: Math.max(Style.spacing.popupRowHeight, toggle.implicitHeight + Style.space(6))
    radius: Style.cornerRadius
    color: rowMouse.containsMouse ? Style.hoverFill : "transparent"

    PlainText {
      id: rowGlyph
      visible: row.glyph !== ""
      anchors.left: parent.left
      anchors.leftMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      width: visible ? Style.space(24) : 0
      text: row.glyph
      font.pixelSize: Style.font.icon
    }
    PlainText {
      anchors.left: rowGlyph.visible ? rowGlyph.right : parent.left
      anchors.leftMargin: rowGlyph.visible ? 0 : Style.space(8)
      anchors.right: toggle.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      text: row.label
    }
    ToggleSwitch {
      id: toggle
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      interactive: false
      checked: row.checked
      foreground: Commons.Color.popups.text
    }
    MouseArea {
      id: rowMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: row.clicked()
    }
  }

  PopupCard {
    id: popup
    anchorItem: root
    bar: root.bar
    owner: root
    open: root.popupOpen
    contentWidth: popup.fittedContentWidth(Style.space(340))
    contentHeight: popup.fittedContentHeight(header.height + Style.space(10) + column.implicitHeight, Style.space(560))

    Item {
      id: header
      width: parent.width
      height: Math.max(title.implicitHeight, clear.implicitHeight, gear.height)

      PlainText {
        id: title
        anchors.left: parent.left
        anchors.right: clear.left
        anchors.verticalCenter: parent.verticalCenter
        text: root.settingsOpen ? strings.t("settings") : strings.t("title")
        font.pixelSize: Style.font.subtitle
        font.bold: true
      }
      Button {
        id: clear
        visible: root.total > 0 && !root.settingsOpen
        anchors.right: gear.left
        anchors.rightMargin: Style.space(4)
        anchors.verticalCenter: parent.verticalCenter
        text: strings.t("markAllRead")
        foreground: Commons.Color.popups.text
        onClicked: root.markAllRead()
      }
      PanelActionButton {
        id: gear
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        iconText: !root.settingsOpen ? "󰒓" : Commons.I18n.rightToLeft ? "󰁔" : "󰁍"
        tooltipText: root.settingsOpen ? strings.t("back") : strings.t("settings")
        foreground: Commons.Color.popups.text
        onClicked: root.settingsOpen = !root.settingsOpen
      }
    }

    // The header stays put; a list taller than the card scrolls under it.
    Flickable {
      id: list
      anchors.top: header.bottom
      anchors.topMargin: Style.space(10)
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.bottom: parent.bottom
      contentWidth: width
      contentHeight: column.implicitHeight
      clip: true
      boundsBehavior: Flickable.StopAtBounds
      flickableDirection: Flickable.VerticalFlick
      // A pixel of slack, as the card's height is rounded.
      interactive: contentHeight > height + 1

      Connections {
        target: root
        function onPopupOpenChanged() { if (root.popupOpen) list.contentY = 0 }
        function onSettingsOpenChanged() { list.contentY = 0 }
      }

      Controls.ScrollBar.vertical: Controls.ScrollBar {
        id: scrollBar
        policy: list.interactive ? Controls.ScrollBar.AlwaysOn : Controls.ScrollBar.AlwaysOff
        contentItem: Rectangle {
          implicitWidth: Style.space(4)
          radius: width / 2
          color: Commons.Color.popups.text
          opacity: scrollBar.pressed ? 0.8 : scrollBar.hovered ? 0.6 : 0.4
        }
      }

      WheelScroll { flickable: list }

      Column {
        id: column
        width: list.width - (list.interactive ? scrollBar.width + Style.space(4) : 0)
        spacing: Style.space(10)

        Column {
          visible: root.settingsOpen
          width: parent.width
          spacing: Style.space(2)

          Repeater {
            model: root.settingsOpen ? Messages.CATALOG : []
            SwitchRow {
              required property var modelData
              glyph: modelData.glyph
              label: modelData.name
              checked: root.isPicked(modelData.id)
              onClicked: root.toggleApp(modelData.id)
            }
          }

          PlainText {
            visible: otherRows.count > 0
            width: parent.width
            topPadding: Style.space(10)
            bottomPadding: Style.space(4)
            leftPadding: Style.space(8)
            text: strings.t("otherApps")
            font.pixelSize: Style.font.caption
            opacity: 0.6
          }
          Repeater {
            id: otherRows
            model: root.settingsOpen ? Messages.others(root.live, root.history, root.appIds) : []
            SwitchRow {
              required property var modelData
              glyph: modelData.glyph
              label: modelData.name
              checked: root.isPicked(modelData.id)
              onClicked: root.toggleApp(modelData.id)
            }
          }

          Item { width: 1; height: Style.space(8) }
          PanelSeparator { width: parent.width; foreground: Commons.Color.popups.text }
          Item { width: 1; height: Style.space(4) }
          SwitchRow {
            label: strings.t("countDismissed")
            checked: root.countDismissed
            onClicked: root.saveSetting("countDismissed", !root.countDismissed)
          }
        }

        PlainText {
          visible: root.total === 0 && !root.settingsOpen
          width: parent.width
          text: strings.t("empty")
          opacity: 0.7
        }

        Repeater {
          model: root.settingsOpen ? [] : root.groups

          Rectangle {
            id: card
            required property var modelData
            width: column.width
            height: content.implicitHeight + Style.space(16)
            radius: Style.cornerRadius
            color: cardMouse.containsMouse ? Style.hoverFill : "transparent"

            MouseArea {
              id: cardMouse
              anchors.fill: parent
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: root.openApp(card.modelData.id)
            }

            Column {
              id: content
              anchors.left: parent.left
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              anchors.margins: Style.space(8)
              spacing: Style.space(6)

              PlainText {
                width: parent.width
                text: card.modelData.glyph + "  " + card.modelData.name + "  " + root.countText(card.modelData.count)
                color: Commons.Color.accent
                font.bold: true
              }

              Repeater {
                model: card.modelData.items

                Column {
                  id: message
                  required property var modelData
                  width: content.width

                  Item {
                    width: parent.width
                    height: summary.implicitHeight
                    PlainText {
                      id: summary
                      anchors.left: parent.left
                      anchors.right: time.left
                      anchors.rightMargin: Style.space(8)
                      text: message.modelData.summary
                    }
                    PlainText {
                      id: time
                      anchors.right: parent.right
                      anchors.baseline: summary.baseline
                      text: root.timeText(message.modelData.ts)
                      font.pixelSize: Style.font.caption
                      opacity: 0.6
                    }
                  }
                  PlainText {
                    visible: text !== ""
                    width: parent.width
                    text: message.modelData.body
                    font.pixelSize: Style.font.bodySmall
                    opacity: 0.7
                  }
                }
              }

              PlainText {
                readonly property int more: card.modelData.count - card.modelData.items.length
                visible: more > 0
                text: strings.tn("more", more).arg(Commons.I18n.formatNumber(more))
                font.pixelSize: Style.font.caption
                opacity: 0.6
              }
            }
          }
        }
      }
    }
  }
}
