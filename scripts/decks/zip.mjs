// A zip made by hand, for the deck packages the tests import: a stored entry needs no
// library, and shelling out to the platform for a zip is a dependency on the platform
// (a fixture built with PowerShell's Compress-Archive failed on CI's Linux).

// CRC-32, because a zip entry carries one and readers check it.
const table = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u16(value) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(value);
  return b;
}

function u32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value >>> 0);
  return b;
}

/** A zip of [members], each {name, data}, stored (not deflated), in this order. */
export function zipOf(members) {
  const locals = [];
  const central = [];
  let offset = 0;

  for (const member of members) {
    const nameBytes = Buffer.from(member.name, "utf8");
    const crc = crc32(member.data);
    const size = member.data.length;

    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20), // version needed
      u16(0x0800), // UTF-8 names
      u16(0), // stored
      u16(0),
      u16(0), // time, date
      u32(crc),
      u32(size),
      u32(size),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
      member.data,
    ]);
    locals.push(local);

    central.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(0x0800),
        u16(0),
        u16(0),
        u16(0),
        u32(crc),
        u32(size),
        u32(size),
        u16(nameBytes.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        nameBytes,
      ]),
    );
    offset += local.length;
  }

  const centralBuffer = Buffer.concat(central);
  return Buffer.concat([
    ...locals,
    centralBuffer,
    Buffer.concat([
      u32(0x06054b50),
      u16(0),
      u16(0),
      u16(central.length),
      u16(central.length),
      u32(centralBuffer.length),
      u32(offset),
      u16(0),
    ]),
  ]);
}
