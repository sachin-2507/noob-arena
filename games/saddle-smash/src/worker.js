// Saddle Smash is a single-player game for now: the worker only serves the files in public/.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
