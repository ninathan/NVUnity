/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const slots = []; let cursor = 0, imageNumber = 0, failBack = true;
const uploads = [], saved = new Set();
const hook = initial => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
};
const jsx = (type, props) => ({ type, props });
const dependencies = {
    react: { useState: hook, useRef: value => hook({ current: value })[0], useCallback: fn => fn, useEffect() {} },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'expo-router': { useFocusEffect() {} },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'react-native': Object.fromEntries(['ActivityIndicator','Image','Modal','ScrollView','Text','TouchableOpacity','View'].map(name => [name,name])),
    'lucide-react-native': {},
    'expo-image-picker': { launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: `photo-${++imageNumber}` }] }) },
    'expo-image-manipulator': { SaveFormat: { JPEG: 'jpg' }, manipulateAsync: async uri => ({ uri, base64: Buffer.from([255,216,255,imageNumber]).toString('base64') }) },
    '../lib/vehicleRegistration': { MAX_DOCUMENT_BYTES: 5242880, validateVehiclePhoto: () => ({ extension: 'jpg', contentType: 'image/jpeg' }) },
    '../lib/supabase': { supabase: {
        auth: { getUser: async () => ({ data: { user: { id: 'resident' } } }) },
        storage: { from: () => ({
            list: async () => ({ data: [] }),
            upload: async (path, bytes) => {
                uploads.push({ path, marker: bytes[3] });
                if (path.includes('--back--') && failBack) { failBack = false; return { error: { message: 'Connection lost', statusCode: '500' } }; }
                if (saved.has(path)) return { error: { statusCode: '409' } };
                saved.add(path); return { error: null };
            },
        }) },
    } },
};
dependencies['react-native'].Alert = { alert() {} };
const out = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('../nvunityMob/components/ResidentValidIds.tsx','utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: out, atob, require: name => { assert.ok(name in dependencies,name); return dependencies[name]; } });
const render = () => { cursor = 0; return out.default({ userId: 'resident' }); };
function nodes(tree) { return !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props?.children)]; }
function text(tree) { return typeof tree === 'string' ? tree : Array.isArray(tree) ? tree.map(text).join('') : tree?.props ? text(tree.props.children) : ''; }
function button(tree,label) { const result = nodes(tree).find(node => node.type === 'TouchableOpacity' && text(node) === label); assert.ok(result,label); return result; }
const settle = () => new Promise(resolve => setImmediate(resolve));
(async () => {
    let tree = render();
    button(tree,'Gallery').props.onPress(); await settle(); tree = render();
    assert.equal(nodes(tree).find(node => node.type === 'Image' && node.props.accessibilityLabel)?.props.source.uri,'photo-1');
    button(tree,'back').props.onPress(); tree = render();
    assert.equal(nodes(tree).filter(node => node.type === 'Image' && node.props.accessibilityLabel).length,0);
    button(tree,'Gallery').props.onPress(); await settle(); tree = render();
    assert.equal(nodes(tree).find(node => node.type === 'Image' && node.props.accessibilityLabel)?.props.source.uri,'photo-2');
    button(tree,'front - Ready').props.onPress(); tree = render();
    assert.equal(nodes(tree).find(node => node.type === 'Image' && node.props.accessibilityLabel)?.props.source.uri,'photo-1');
    button(tree,'Save front and back').props.onPress(); await settle(); tree = render();
    assert.equal(uploads.length,2); assert.equal(uploads[0].marker,1); assert.equal(uploads[1].marker,2);
    assert.ok(uploads[0].path.includes('--front--')); assert.ok(uploads[1].path.includes('--back--'));
    button(tree,'Save front and back').props.onPress(); await settle();
    assert.equal(uploads[2].path,uploads[0].path); assert.equal(uploads[3].path,uploads[1].path);
    assert.equal(saved.size,2);
    console.log('PASS: separate side previews, front preserved after choosing back, both images uploaded correctly, partial failure retries without duplicates');
})().catch(error => { console.error(error); process.exitCode = 1; });
