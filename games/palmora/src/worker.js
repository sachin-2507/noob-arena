// Palmora is single-player and runs entirely in the browser: this Worker only serves the files in public/.
export default {
  fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
