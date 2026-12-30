import { type ReliefKind, relief } from './relief';

// Makes the pictures of one surface away from the page, which goes on loading meanwhile.
addEventListener('message', ({ data }: MessageEvent<ReliefKind>) => {
  const made = relief(data);
  postMessage(made, { transfer: [made.color.buffer, made.normal.buffer, made.detail.buffer] });
});
