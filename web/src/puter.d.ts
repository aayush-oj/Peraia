export {};

declare global {
  interface Window {
    puter?: {
      auth: {
        isSignedIn(): boolean;
        signIn(options?: { attempt_temp_user_creation?: boolean; request_auth?: boolean }): Promise<unknown>;
        signOut(): Promise<void>;
        getUser(): Promise<{ uuid: string; username?: string; email_confirmed?: boolean; is_temp?: boolean }>;
      };
      ai: {
        listModelProviders(): Promise<string[]>;
        listModels(provider?: string): Promise<Array<{
          id?: string;
          puterId?: string;
          provider?: string;
          aliases?: string[];
          name?: string;
          modalities?: { input?: string[]; output?: string[] };
        }>>;
        chat(
          messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
          testMode: boolean,
          options: {
            model: string;
            provider?: string;
            fallback: false;
            stream: true;
            temperature?: number;
            max_tokens?: number;
          }
        ): Promise<AsyncIterable<{ type?: string; text?: string; message?: string; finish_reason?: string }>>;
      };
    };
  }
}
