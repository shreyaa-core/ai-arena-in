// Prepares the graphics programs (shaders) of the game before it starts. The game would
// make them one by one while the page stands still; here the graphics card's driver works
// on all of them at once, in the background. When the game asks for the same program a
// moment later, the browser still has it.
//
// `scripts/export-web.mjs` records which programs those are. If the list is missing or out
// of date, the game still works and only starts more slowly.

/** Programs as { shaders: [[type, source]], names: [[place, name]], feedback }, made small: they are nearly the same. */
export function pack(programs) {
  const lines = [];
  const places = new Map(); // Line -> where it is in `lines`
  const packText = (text) => {
    const runs = []; // From, count, from, count…
    for (const line of text.split("\n")) {
      const next = runs.length ? runs.at(-2) + runs.at(-1) : -1;
      if (next >= 0 && lines[next] === line) {
        runs[runs.length - 1] += 1;
        continue;
      }
      let place = places.get(line);
      if (place === undefined) {
        place = lines.push(line) - 1;
        places.set(line, place);
      }
      if (place === next) runs[runs.length - 1] += 1;
      else runs.push(place, 1);
    }
    return runs;
  };
  const packed = programs.map((one) => ({ ...one, shaders: one.shaders.map(([type, text]) => [type, packText(text)]) }));
  return { lines, programs: packed };
}

export function unpack({ lines, programs }) {
  const unpackText = (runs) => {
    const text = [];
    for (let i = 0; i < runs.length; i += 2) text.push(...lines.slice(runs[i], runs[i] + runs[i + 1]));
    return text.join("\n");
  };
  return programs.map((one) => ({ ...one, shaders: one.shaders.map(([type, runs]) => [type, unpackText(runs)]) }));
}

/** Resolves when all are ready, or when this browser cannot do it in the background. */
export async function prepare(programs, extensions, onProgress, longest = 25000) {
  const gl = document.createElement("canvas").getContext("webgl2", { alpha: false, antialias: false });
  const parallel = extensions.includes("KHR_parallel_shader_compile") && gl?.getExtension("KHR_parallel_shader_compile");
  if (!parallel) return false;
  // The browser only takes programs for the same if the same extensions are on
  for (const name of extensions) gl.getExtension(name);

  let waiting = programs.map(({ shaders, names, feedback }) => {
    const program = gl.createProgram();
    for (const [type, source] of shaders) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    for (const [place, name] of names) gl.bindAttribLocation(program, place, name);
    if (feedback) gl.transformFeedbackVaryings(program, ...feedback);
    gl.linkProgram(program);
    return program;
  });
  const until = performance.now() + longest;
  while (waiting.length && performance.now() < until && !gl.isContextLost()) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    waiting = waiting.filter((program) => {
      if (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return true;
      gl.getProgramParameter(program, gl.LINK_STATUS); // Only now does the browser keep it for the game
      return false;
    });
    onProgress(1 - waiting.length / programs.length);
  }
  return !waiting.length;
}
