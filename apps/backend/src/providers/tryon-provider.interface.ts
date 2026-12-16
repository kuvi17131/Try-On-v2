export interface GenerateTryOnInput {
  personImage: Buffer;
  garmentImage: Buffer;
  fitPrompt?: string;
}

export interface GenerateTryOnOutput {
  image: Buffer;
  contentType: string;
}

export class TryOnProviderError extends Error {
  public readonly code: string;
  public readonly safeMessage: string;
  public readonly httpStatus: number | null;
  public readonly sanitizedBody?: string;

  constructor(params: {
    code: string;
    safeMessage: string;
    httpStatus: number | null;
    sanitizedBody?: string;
    cause?: unknown;
  }) {
    super(params.safeMessage, { cause: params.cause });
    this.code = params.code;
    this.safeMessage = params.safeMessage;
    this.httpStatus = params.httpStatus;
    this.sanitizedBody = params.sanitizedBody;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface TryOnProvider {
  readonly name: string;
  generateTryOn(input: GenerateTryOnInput): Promise<GenerateTryOnOutput>;
}
