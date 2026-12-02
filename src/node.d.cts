export * from './index.cjs';

export interface FromDocsOptions {
  /** URL where the docs are published, e.g. "https://example.com/docs". */
  baseUrl: string;
  title?: string;
  summary?: string;
  details?: string;
  /** Added to every page URL, e.g. ".md" or ".html". Default "". */
  extension?: string;
  /** File or folder names to skip. */
  ignore?: string[];
  /** Also build llms-full.txt with every page's content. Default true. */
  full?: boolean;
}

export declare function frontMatter(source: string): { data: Record<string, string>; body: string };
export declare function fromDocs(
  dir: string,
  options: FromDocsOptions,
): Promise<{ llmsTxt: string; llmsFullTxt: string | null; pages: number }>;
