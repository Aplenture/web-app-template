/**
 * A small FTPS server for the test of the deploy. It knows only the commands for writing, so a test
 * fails if the deploy reads anything.
 */
import { createServer, type Server, type Socket } from "node:net";
import path from "node:path";
import { createSecureContext, type SecureContext, TLSSocket } from "node:tls";

interface Options {
  key: string;
  certificate: string;
  user: string;
  password: string;
}

interface Session {
  folder: string;
  isEncrypted: boolean;
  isLoggedIn: boolean;
  /** The content that arrives through the second connection. */
  upload?: Promise<string>;
}

export class FtpsTestServer {
  readonly files = new Map<string, string>();
  readonly folders = new Set(["/"]);
  /** Every command of the clients, in order. */
  readonly commands: string[] = [];
  /** The upload of files with this ending fails. */
  brokenEnding: string | undefined;
  /** Files with this ending cannot be deleted at the moment. */
  busyEnding: string | undefined;

  readonly #options: Options;
  readonly #context: SecureContext;
  readonly #server = createServer({ noDelay: true }, (socket) => {
    const session = { folder: "/", isEncrypted: false, isLoggedIn: false };
    socket.write("220 Ready\r\n");
    this.#listenTo(socket, session);
  });

  constructor(options: Options) {
    this.#options = options;
    this.#context = createSecureContext({
      key: options.key,
      cert: options.certificate,
    });
  }

  async start(): Promise<number> {
    return listen(this.#server);
  }

  stop(): void {
    this.#server.close();
  }

  #listenTo(socket: Socket, session: Session): void {
    socket.on("error", () => socket.destroy());
    socket.on("data", (data: Buffer) => {
      const line = data.toString().trim();
      this.commands.push(line);
      // Only after this answer, the client sends the content of the file.
      if (line.startsWith("STOR ")) socket.write("150 Send it\r\n");
      if (line.startsWith("AUTH ")) {
        socket.removeAllListeners("data");
        socket.write("234 Start now\r\n");
        session.isEncrypted = true;
        this.#listenTo(this.#secure(socket), session);
      } else {
        void this.#answer(line, session).then((answer) =>
          socket.write(`${answer}\r\n`),
        );
      }
    });
  }

  #secure(socket: Socket): TLSSocket {
    return new TLSSocket(socket, {
      isServer: true,
      secureContext: this.#context,
    });
  }

  async #answer(line: string, session: Session): Promise<string> {
    const [, command = "", value = ""] = /^(\S+) ?(.*)$/u.exec(line) ?? [];
    if (!session.isEncrypted) return "534 Encryption is missing";
    if (command === "USER") return "331 Password";
    if (command === "PASS") return this.#logIn(value, session);
    if (!session.isLoggedIn) return "530 Not logged in";
    const name = path.posix.resolve(session.folder, value);
    return this.#work[command]?.(name, session) ?? "502 Only for writing";
  }

  #logIn(password: string, session: Session): string {
    session.isLoggedIn =
      password === this.#options.password &&
      this.commands.includes(`USER ${this.#options.user}`);
    return session.isLoggedIn ? "230 Welcome" : "530 Wrong password";
  }

  readonly #work: Record<
    string,
    (name: string, session: Session) => string | Promise<string>
  > = {
    PBSZ: () => "200 OK",
    PROT: () => "200 OK",
    TYPE: () => "200 OK",
    QUIT: () => "221 Bye",
    PWD: (_name, { folder }) => `257 "${folder}"`,
    CWD: (name, session) => {
      if (!this.folders.has(name)) return "550 No such folder";
      session.folder = name;
      return "250 OK";
    },
    MKD: (name) => {
      this.folders.add(name);
      return "257 Created";
    },
    DELE: (name) => {
      if (name.endsWith(this.busyEnding ?? "\0")) return "450 Busy";
      return this.files.delete(name) ? "250 Deleted" : "550 No file";
    },
    RMD: (name) => {
      const content = [...this.files.keys(), ...this.folders];
      const isEmpty = !content.some((other) => other.startsWith(`${name}/`));
      return isEmpty && this.folders.delete(name)
        ? "250 Deleted"
        : "550 Not empty";
    },
    EPSV: async (_name, session) => {
      const server = createServer();
      session.upload = this.#receive(server);
      return `229 Connect (|||${await listen(server)}|)`;
    },
    STOR: async (name, { upload }) => {
      const content = (await upload) ?? "";
      const isBroken = name.endsWith(this.brokenEnding ?? "\0");
      this.files.set(name, isBroken ? "incomplete" : content);
      return isBroken ? "552 The disk is full" : "226 Done";
    },
  };

  /** The client connects before it names the file, so the content has to wait. */
  #receive(server: Server): Promise<string> {
    return new Promise((resolve) => {
      server.once("connection", (socket) => {
        server.close();
        const chunks: Buffer[] = [];
        const secured = this.#secure(socket);
        secured.on("error", () => socket.destroy());
        secured.on("data", (chunk: Buffer) => chunks.push(chunk));
        secured.on("end", () => {
          secured.end();
          resolve(Buffer.concat(chunks).toString());
        });
      });
    });
  }
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(typeof address === "object" && address ? address.port : 0);
    });
  });
}
