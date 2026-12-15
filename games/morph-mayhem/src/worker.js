// Morph Mayhem is a single-player game that runs fully in the browser,
// so the Worker only serves the files in public/.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
