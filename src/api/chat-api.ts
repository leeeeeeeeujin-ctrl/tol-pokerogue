import { ApiBase } from "#api/api-base";

export interface ChatMessage {
  id: number;
  nickname: string;
  body: string;
  createdAt: string;
  mine: boolean;
}

export class PokerogueChatApi extends ApiBase {
  public async getProfile(): Promise<string | null> {
    try {
      const response = await this.doGet("/chat/profile");
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { nickname: string };
      return data.nickname;
    } catch (err) {
      console.warn("Could not get chat profile!", err);
      return null;
    }
  }

  public async setProfile(nickname: string): Promise<string | null> {
    try {
      const response = await this.doPost("/chat/profile", { nickname });
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { nickname: string };
      return data.nickname;
    } catch (err) {
      console.warn("Could not update chat profile!", err);
      return null;
    }
  }

  public async getMessages(after?: number): Promise<ChatMessage[] | null> {
    const params = new URLSearchParams({ limit: "30" });
    if (after) {
      params.set("after", String(after));
    }

    try {
      const response = await this.doGet(`/chat/messages?${params}`);
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { messages: ChatMessage[] };
      return data.messages;
    } catch (err) {
      console.warn("Could not get chat messages!", err);
      return null;
    }
  }

  public async postMessage(body: string, nickname: string): Promise<ChatMessage | null> {
    try {
      const response = await this.doPost("/chat/message", { body, nickname });
      if (!response.ok) {
        return null;
      }
      const data = (await response.json()) as { message: ChatMessage };
      return data.message;
    } catch (err) {
      console.warn("Could not post chat message!", err);
      return null;
    }
  }
}
