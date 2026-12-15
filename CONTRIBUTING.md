# Contributing

Thanks for helping out!

1. Fork the repo and create a branch.
2. `npm install`, then `npm run dev` and open <http://localhost:8787>.
3. Make your change. Please test it on the devices it affects (touch, keyboard, controller).
4. Run `npm run format` and `npm run check`.
5. Open a pull request describing what changed and how you tested it.

Bug reports are welcome too: say which game, which device and browser, and what happened.

## Code style

- Plain JavaScript, no build step. Games load their files with `<script>` tags in order.
- Prettier formats everything (`npm run format`); EditorConfig sets indentation for other files.
- Use relative URLs inside games, so they work both on their own address and inside the lobby.
