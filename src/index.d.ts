export interface LlmsLink {
  title: string;
  url: string;
  notes: string | null;
}

export interface LlmsSection {
  name: string;
  links: LlmsLink[];
}

/** Result of parse(): structured data plus line numbers. */
export interface ParsedLlmsTxt {
  title: string | null;
  summary: string | null;
  details: string;
  sections: (LlmsSection & {
    line: number;
    /** loose: true when there is text between the link and the colon, e.g. "- [A](url) (beta): notes". */
    links: (LlmsLink & { line: number; loose?: true })[];
    /** Lines in the section that are not links. */
    other: { text: string; line: number }[];
  })[];
  lines: { title: number | null; summary: number | null };
}

export interface Issue {
  line: number;
  message: string;
}

export interface ValidationResult {
  /** true when there are no errors (warnings are allowed). */
  valid: boolean;
  errors: Issue[];
  warnings: Issue[];
  doc: ParsedLlmsTxt;
}

/** Input for stringify() / generate(). */
export interface LlmsTxtData {
  title: string;
  summary?: string | null;
  details?: string | null;
  sections?: { name: string; links: { title: string; url: string; notes?: string | null }[] }[];
}

/** Plain JSON returned by toJSON(). */
export interface LlmsTxtJSON {
  title: string | null;
  summary: string | null;
  details: string | null;
  sections: { name: string; optional: boolean; links: LlmsLink[]; /** Non-link lines found in the section. */ text: string[] }[];
}

export interface FromSitemapOptions {
  title?: string;
  summary?: string;
  details?: string;
  /** Fetch every page for its real <title> and meta description. Default false. */
  fetchTitles?: boolean;
  /** Maximum number of pages. Default 500. */
  maxUrls?: number;
  /** Skip URLs containing these strings or matching these patterns. */
  exclude?: (string | RegExp)[];
  /** Parallel page requests when fetchTitles is on. Default 5. */
  concurrency?: number;
  /** Request timeout in milliseconds. Default 15000. */
  timeout?: number;
  fetch?: typeof fetch;
}

export interface CheckResult {
  site: string;
  llmsTxt: {
    url: string;
    found: boolean;
    status: number;
    valid: boolean;
    errors: Issue[];
    warnings: Issue[];
    data: LlmsTxtJSON | null;
  };
  llmsFullTxt: { url: string; found: boolean; status: number };
}

export declare const OPTIONAL_SECTION: 'Optional';
export declare function parse(text: string): ParsedLlmsTxt;
export declare function validate(text: string): ValidationResult;
export declare function stringify(data: LlmsTxtData): string;
export declare function generate(data: LlmsTxtData): string;
export declare function toJSON(text: string): LlmsTxtJSON;

export declare function siteOrigin(input: string): string;
export declare function pageInfo(html: string): { title: string | null; description: string | null };
export declare function sitemapUrls(xml: string): { isIndex: boolean; urls: string[] };
export declare function fromSitemap(sitemap: string, options?: FromSitemapOptions): Promise<string>;
export declare function fromSite(site: string, options?: FromSitemapOptions): Promise<string>;
export declare function check(site: string, options?: { timeout?: number; fetch?: typeof fetch }): Promise<CheckResult>;
