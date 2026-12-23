// Apex Circuit is a single-player game: the worker only serves the files in public/.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
