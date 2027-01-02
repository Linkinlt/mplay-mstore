/* Rubik 3×3 solver in the background, so the screen does not freeze while the tables are built. */
importScripts("cube.js", "solve.js");
var ready = false;
self.onmessage = function (e) {
  var d = e.data;
  if (d.cmd === "init") {
    if (!ready) { Cube.initSolver(); ready = true; }
    self.postMessage({ cmd: "init" });
  } else if (d.cmd === "solve") {
    var out = null;
    try { out = Cube.fromString(d.cube).solve(); } catch (err) { out = null; }
    self.postMessage({ cmd: "solve", algorithm: out });
  }
};
