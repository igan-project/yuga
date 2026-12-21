// NOTE: moment-parseformat has no types, this is the part the tests use.
declare module "moment-parseformat" {
  const parseFormat: (
    text: string | number,
    options?: { preferredOrder?: string | Record<string, string>; preferLongFormat?: boolean }
  ) => string | undefined;

  export default parseFormat;
}
