# Messages waiting for Omarchy

A bar widget for the [Omarchy](https://omarchy.org) shell that shows which chat and mail apps have notifications waiting, with an icon and a count for each. When nothing is waiting, it shows one dim icon.

![The card listing waiting messages, using made-up data](docs/screenshots/messages.png)

- **Left click** opens a card listing the waiting messages, newest first. Click an app's section to open that app.
- **Right or middle click** marks everything as read.
- Spending about a second in an app's window marks its messages as read.
- The count is the number of notifications you haven't looked at since they arrived. It isn't the app's own unread count.

## Install

```bash
omarchy plugin add https://github.com/iwonderdesigns/omarchy-plugin-messages.git
omarchy bar put iwonderdesigns.omarchy-plugin-messages --after omarchy.weather
```

## Choose apps

Open the card and click the gear. Changes save immediately.

![The app switches](docs/screenshots/settings.png)

Built in: Microsoft Teams, Thunderbird, Omamail, Slack, Discord, WhatsApp, Signal, Telegram, Google Messages, HEY and Zoom. Other apps and sites appear in the list once they've sent a notification. Web apps are recognised by the site that sent the notification.

The settings are stored with the widget's entry in `~/.config/omarchy/shell.json`:

| Setting | Default | What it does |
|---|---|---|
| `apps` | `["teams", "thunderbird"]` | Which apps to count |
| `countDismissed` | `true` | Keep counting a notification after its pop-up is dismissed |

## Keyboard shortcut

Bind a key to this command to open and close the card:

```bash
omarchy-shell shell toggle iwonderdesigns.omarchy-plugin-messages '{}'
```

## How it works

The widget reads the files Omarchy's notification service keeps in `~/.local/state/omarchy/notifications/`. It makes no network requests. When each app was last read is kept in `~/.local/state/iwonderdesigns.omarchy-plugin-messages.json`. Omarchy keeps closed notifications for a limited time, so old ones drop off the count.

Notification text is always drawn as plain text, never as rich text.

## Development

```bash
node --test
omarchy plugin validate .
```

The shell can keep running old code after you save a change. If it does, run `omarchy restart shell`.

## License

[MIT](LICENSE)
