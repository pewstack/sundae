export function usage(code: string) {
  return {
    docs: {
      canvas: { sourceState: 'hidden' },
      source: { code, language: 'tsx' },
    },
  } as const;
}
