/**
 * The `-u` extension of a locale tag (`-u-nu-arab-ca-persian`), or its private use part (`-x-…`,
 * whose `-u-ca` isn't an extension) when that comes first, the first group.
 */
export const extension: RegExp = /(-x-.*)|-u(-\w\w+)+/i;
