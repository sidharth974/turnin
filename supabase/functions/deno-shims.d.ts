// Minimal Deno surface used by the edge functions, so `tsc` can type-check them without the Deno toolchain.
declare namespace Deno {
  const env: { get(key: string): string | undefined };
  function serve(handler: (req: Request) => Response | Promise<Response>): unknown;
}
