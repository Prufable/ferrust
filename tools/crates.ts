/** The crates chapters may use, with everything those need. */
export const CRATES = [
  // Used in chapters
  ...['tokio', 'tokio-macros', 'tokio-stream', 'futures-util', 'rayon', 'crossbeam', 'parking_lot'],
  ...['serde', 'serde_derive', 'serde_json', 'anyhow', 'thiserror', 'thiserror-impl', 'rand', 'itertools'],
  ...['syn', 'quote', 'proc-macro2'],
  // Needed by those
  ...['pin-project-lite', 'bytes', 'libc', 'futures-core', 'futures-task', 'futures-io', 'futures-sink'],
  ...['futures-channel', 'futures-macro', 'slab', 'memchr', 'rayon-core', 'either', 'crossbeam-channel'],
  ...['crossbeam-deque', 'crossbeam-epoch', 'crossbeam-queue', 'crossbeam-utils', 'parking_lot_core'],
  ...['lock_api', 'scopeguard', 'smallvec', 'cfg-if', 'serde_core', 'itoa', 'zmij', 'rand_core'],
  ...['rand_chacha', 'ppv-lite86', 'zerocopy', 'zerocopy-derive', 'getrandom', 'wasi', 'wasip2'],
  ...['unicode-ident', 'log', 'num_cpus', 'mio', 'thread_local', 'once_cell', 'wit-bindgen', 'tracing'],
  ...['tracing-core', 'backtrace', 'petgraph', 'fixedbitset', 'indexmap', 'hashbrown', 'equivalent'],
  ...[
    'foldhash',
    'allocator-api2',
    'rustc-demangle',
    'addr2line',
    'gimli',
    'object',
    'miniz_oxide',
    'adler2',
  ],
];
