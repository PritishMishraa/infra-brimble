import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api.ts";
import { qk } from "../lib/queryKeys.ts";

type Mode = "git" | "upload";

interface Props {
  onCreated: (id: string) => void;
}

export const CreateDeploymentForm = ({ onCreated }: Props) => {
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>("git");
  const [name, setName] = useState("");
  const [repo, setRepo] = useState("");
  const [ref, setRef] = useState("main");
  const [file, setFile] = useState<File | null>(null);

  const create = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
      if (!trimmedName) throw new Error("name required");

      if (mode === "git") {
        if (!repo.trim()) throw new Error("repo URL required");
        return api.createDeployment({
          name: trimmedName,
          source: { kind: "git", repo: repo.trim(), ref: ref.trim() || "main" },
        });
      }
      if (!file) throw new Error("file required");
      const upload = await api.uploadArchive(file);
      return api.createDeployment({
        name: trimmedName,
        source: { kind: "upload", uploadId: upload.uploadId },
      });
    },
    onSuccess: async (dep) => {
      await qc.invalidateQueries({ queryKey: qk.deployments });
      onCreated(dep.id);
      setName("");
      setRepo("");
      setRef("main");
      setFile(null);
    },
  });

  const error = create.error
    ? create.error instanceof Error
      ? create.error.message
      : String(create.error)
    : null;

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200">New deployment</h2>
        <div className="flex rounded-lg bg-zinc-900 p-0.5 ring-1 ring-zinc-800">
          {(["git", "upload"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                mode === m
                  ? "bg-zinc-700 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {m === "git" ? "Git URL" : "Upload"}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-zinc-400">Name</span>
        <input
          className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-sky-700 focus:outline-none"
          placeholder="my-app"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>

      {mode === "git" ? (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-zinc-400">Git repo URL</span>
            <input
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-sky-700 focus:outline-none"
              placeholder="https://github.com/owner/repo"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-zinc-400">Ref / branch</span>
            <input
              className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder-zinc-600 focus:border-sky-700 focus:outline-none"
              placeholder="main"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            />
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-zinc-400">
            Project archive (.tar.gz or .zip)
          </span>
          <input
            type="file"
            accept=".tar.gz,.tgz,.zip"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 file:mr-3 file:rounded file:border-0 file:bg-zinc-700 file:px-3 file:py-1.5 file:text-xs file:text-zinc-100"
          />
        </label>
      )}

      {error ? (
        <div className="rounded-md border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={create.isPending}
        className="rounded-md bg-sky-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-500 active:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {create.isPending ? "Deploying…" : "Deploy"}
      </button>
    </form>
  );
};
