/** Control pages share one serialized command sender and its acknowledged result. */
export type SendCommand = (command: object) => Promise<{ readonly result?: { readonly type: string; readonly reason?: string } } | undefined>;
