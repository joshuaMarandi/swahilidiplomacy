// Reads and writes .glb model files for build-gazelle.mjs and build-lion.mjs.
import { readFileSync, writeFileSync } from "node:fs";

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const WIDTH = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 };
const FLOAT = 5126;

export function openGlb(path) {
  const file = readFileSync(path);
  const jsonLength = file.readUInt32LE(12);
  const source = JSON.parse(file.subarray(20, 20 + jsonLength));
  const bytes = (view) => {
    const { byteOffset = 0, byteLength } = source.bufferViews[view];
    return file.subarray(28 + jsonLength + byteOffset, 28 + jsonLength + byteOffset + byteLength);
  };
  const read = (index) => {
    const { bufferView, byteOffset = 0, count, type, componentType } = source.accessors[index];
    const [size, width] = [SIZE[type], WIDTH[componentType]];
    const step = source.bufferViews[bufferView].byteStride ?? size * width;
    const data = bytes(bufferView);
    return Array.from({ length: count * size }, (_, i) => {
      const at = byteOffset + Math.floor(i / size) * step + (i % size) * width;
      return componentType === FLOAT ? data.readFloatLE(at) : data.readUIntLE(at, width);
    });
  };
  return { source, bytes, read };
}

/** Collects the parts of a new file. `save` adds them to the description and returns the size in bytes. */
export function newGlb() {
  const [chunks, bufferViews, accessors] = [[], [], []];
  let total = 0;
  const store = (data, target, byteStride) => {
    const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const pad = Buffer.alloc((4 - (buffer.length % 4)) % 4);
    bufferViews.push({ buffer: 0, byteOffset: total, byteLength: buffer.length, ...(target && { target }), ...(byteStride && { byteStride }) });
    chunks.push(buffer, pad);
    total += buffer.length + pad.length;
    return bufferViews.length - 1;
  };
  const accessor = (data, type, componentType, extra = {}, target, stride) => {
    const count = stride ? data.byteLength / stride : data.length / SIZE[type];
    accessors.push({ bufferView: store(data, target, stride), componentType, count, type, ...extra });
    return accessors.length - 1;
  };
  const save = (path, json) => {
    const text = Buffer.from(JSON.stringify({ ...json, accessors, bufferViews, buffers: [{ byteLength: total }] }));
    const padded = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, " ")]);
    const head = Buffer.alloc(20);
    [0x46546c67, 2, 28 + padded.length + total, padded.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, i * 4));
    const middle = Buffer.alloc(8);
    middle.writeUInt32LE(total, 0);
    middle.writeUInt32LE(0x004e4942, 4);
    writeFileSync(path, Buffer.concat([head, padded, middle, ...chunks]));
    return 28 + padded.length + total;
  };
  return { store, accessor, save };
}
