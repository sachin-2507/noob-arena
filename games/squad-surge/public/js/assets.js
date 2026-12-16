/* Where the big files (textures, the HDR sky light) are downloaded from.

   On the live site they come from jsDelivr's copy of the GitHub repository: workers.dev serves large files
   very slowly on some networks (tens of KB/s, so the game took minutes to load), while jsDelivr serves the
   same files at several MB/s. The copy is pinned to a commit, so it never changes under the game and can
   be cached for good. Any file that fails there (missing at that commit, jsDelivr down) is fetched from
   this site instead.

   When a file in public/assets changes, set PIN to a commit that has the new version (npm run check
   fails until then). */
export const PIN = '87bb0ae2ede24610395571b0433f84628452000c';
const REPO = 'sachin-2507/noob-arena';
const LIVE = /\.workers\.dev$/.test(location.hostname) || /[?&]cdn\b/.test(location.search); // ?cdn: test it locally
const CDN = LIVE ? `https://cdn.jsdelivr.net/gh/${REPO}@${PIN}/games/squad-surge/public/` : '';

/** The places to try for a file under public/ (e.g. 'assets/tex/x.jpg'), fastest first. */
export const assetUrls = (path) => (CDN ? [CDN + path, path] : [path]);

/** Load with a three.js loader, trying each place in turn; rejects only if all of them fail. */
export function loadAsset(loader, path, onProgress) {
  const urls = assetUrls(path);
  return new Promise((resolve, reject) => {
    const next = (k, err) => {
      if (k >= urls.length) return reject(err);
      loader.load(urls[k], resolve, onProgress, (e) => next(k + 1, e));
    };
    next(0);
  });
}
