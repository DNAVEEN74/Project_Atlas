const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
// Load actual TypeScript implementations with isolated infrastructure doubles.
module.exports = function loader(mocks = {}) {
    const cache = new Map();
    function load(filename) {
        filename = path.resolve(__dirname, '..', filename);
        if (cache.has(filename)) return cache.get(filename).exports;
        const mod = { exports: {} }; cache.set(filename, mod);
        const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
        const customRequire = id => {
            if (Object.hasOwn(mocks, id)) return mocks[id];
            if (id.startsWith('@/')) return load(`src/${id.slice(2)}.ts`);
            if (id.startsWith('.')) return load(path.resolve(path.dirname(filename), id + '.ts'));
            return require(id);
        };
        vm.runInThisContext(`(function(require,module,exports){${output}\n})`, { filename })(customRequire, mod, mod.exports);
        return mod.exports;
    }
    return load;
};
