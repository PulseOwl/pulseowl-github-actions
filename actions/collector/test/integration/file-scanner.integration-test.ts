import * as core from "@actions/core";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfigurationError } from "../../src/errors";
import {
  calculateSha256,
  MAX_SCANNED_FILES,
  ScannedFile,
  scanFiles,
  ScanningRule,
} from "../../src/file-scanner";

// Only mock @actions/core so glob and node:fs/promises run against a real filesystem
vi.mock("@actions/core", () => ({
  info: vi.fn(),
  warning: vi.fn(),
}));

async function createFile(
  rootDir: string,
  relativePath: string,
  content = "sample content\n",
): Promise<string> {
  const fullPath = path.join(rootDir, relativePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, "utf-8");
  return fullPath;
}

function sortedPaths(files: ScannedFile[]): string[] {
  return files.map((file) => file.path.replaceAll("\\", "/")).sort();
}

describe("file-scanner integration", () => {
  let originalCwd: string;
  let originalWorkspace: string | undefined;
  let workspaceDir: string;
  let extraTempDirs: string[];

  beforeEach(async () => {
    vi.clearAllMocks();
    originalCwd = process.cwd();
    originalWorkspace = process.env.GITHUB_WORKSPACE;
    extraTempDirs = [];

    // Resolve symlinks (e.g. /var -> /private/var on macOS) so workspace matches fs.realpath()
    workspaceDir = await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), "pulseowl-scanner-")),
    );
    process.chdir(workspaceDir);
    process.env.GITHUB_WORKSPACE = workspaceDir;
  });

  afterEach(async () => {
    process.chdir(originalCwd);

    if (originalWorkspace === undefined) {
      delete process.env.GITHUB_WORKSPACE;
    } else {
      process.env.GITHUB_WORKSPACE = originalWorkspace;
    }

    await fs.rm(workspaceDir, { recursive: true, force: true });
    for (const dir of extraTempDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  describe("Exact file paths", () => {
    it("matches .github/workflows/ci.yml inside a dot-directory exactly", async () => {
      const ciContent = "name: CI\non: [push]\n";
      await createFile(workspaceDir, ".github/workflows/ci.yml", ciContent);
      await createFile(
        workspaceDir,
        ".github/workflows/release.yml",
        "name: Release\n",
      );
      await createFile(
        workspaceDir,
        "packages/a/.github/workflows/ci.yml",
        "name: Nested\n",
      );

      const rules: ScanningRule[] = [
        {
          id: "rule-ci",
          sourceFileGlobPatterns: [".github/workflows/ci.yml"],
        },
      ];

      const results = await scanFiles(rules);

      expect(results).toHaveLength(1);
      expect(results[0]).toEqual({
        path: ".github/workflows/ci.yml",
        content: ciContent,
        contentHash: await calculateSha256(ciContent),
        matchedRuleIds: ["rule-ci"],
      });
    });

    it("matches .env.prd at repo root only", async () => {
      const envContent = "NODE_ENV=production\n";
      await createFile(workspaceDir, ".env.prd", envContent);
      await createFile(workspaceDir, ".env.dev", "NODE_ENV=development\n");
      await createFile(workspaceDir, ".env.prd.local", "SECRET=1\n");
      await createFile(workspaceDir, "apps/api/.env.prd", "NESTED=1\n");

      const rules: ScanningRule[] = [
        {
          id: "rule-env",
          sourceFileGlobPatterns: [".env.prd"],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual([".env.prd"]);
      expect(results[0]?.content).toBe(envContent);
      expect(results[0]?.contentHash).toBe(await calculateSha256(envContent));
    });
  });

  describe("Glob patterns", () => {
    it("matches **/{Dockerfile,Containerfile}* variants anywhere (excluding directories and hidden dirs)", async () => {
      await createFile(workspaceDir, "Dockerfile", "FROM node:24\n");
      await createFile(workspaceDir, "Dockerfile.dev", "FROM node:24-alpine\n");
      await createFile(workspaceDir, "Containerfile", "FROM fedora:41\n");
      await createFile(
        workspaceDir,
        "apps/web/Dockerfile",
        "FROM nginx:1.27\n",
      );
      await createFile(
        workspaceDir,
        "apps/worker/Containerfile.prod",
        "FROM debian:bookworm\n",
      );
      await createFile(workspaceDir, "apps/web/README.md", "# Web\n");
      await createFile(workspaceDir, ".hidden/Dockerfile", "FROM alpine\n");
      // Directory matching the pattern should be omitted due to nodir: true
      await fs.mkdir(path.join(workspaceDir, "Dockerfile.dir"), {
        recursive: true,
      });

      const rules: ScanningRule[] = [
        {
          id: "rule-containers",
          sourceFileGlobPatterns: ["**/{Dockerfile,Containerfile}*"],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual([
        "Containerfile",
        "Dockerfile",
        "Dockerfile.dev",
        "apps/web/Dockerfile",
        "apps/worker/Containerfile.prod",
      ]);
    });

    it("matches **/*.tf at root and any nested depth", async () => {
      await createFile(
        workspaceDir,
        "main.tf",
        'terraform { required_version = ">= 1.9" }\n',
      );
      await createFile(
        workspaceDir,
        "infra/vpc.tf",
        'resource "aws_vpc" "main" {}\n',
      );
      await createFile(
        workspaceDir,
        "infra/modules/db/rds.tf",
        'resource "aws_db_instance" "db" {}\n',
      );
      await createFile(workspaceDir, "infra/terraform.tfvars", 'env = "prd"\n');
      await fs.mkdir(path.join(workspaceDir, "infra/not-a-file.tf"), {
        recursive: true,
      });

      const rules: ScanningRule[] = [
        {
          id: "rule-tf",
          sourceFileGlobPatterns: ["**/*.tf"],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual([
        "infra/modules/db/rds.tf",
        "infra/vpc.tf",
        "main.tf",
      ]);
    });

    it("matches apps/*/Dockerfile one level deep only (no recursion)", async () => {
      await createFile(workspaceDir, "Dockerfile", "FROM scratch\n");
      await createFile(workspaceDir, "apps/Dockerfile", "FROM scratch\n");
      await createFile(workspaceDir, "apps/api/Dockerfile", "FROM node:24\n");
      await createFile(workspaceDir, "apps/web/Dockerfile", "FROM node:24\n");
      await createFile(
        workspaceDir,
        "apps/api/nested/Dockerfile",
        "FROM node:24\n",
      );

      const rules: ScanningRule[] = [
        {
          id: "rule-apps-docker",
          sourceFileGlobPatterns: ["apps/*/Dockerfile"],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual([
        "apps/api/Dockerfile",
        "apps/web/Dockerfile",
      ]);
    });
  });

  describe("Common pitfalls & workspace boundaries", () => {
    it("does not match repo-root Dockerfile when pattern has leading /", async () => {
      await createFile(workspaceDir, "Dockerfile", "FROM node:24\n");

      const rules: ScanningRule[] = [
        {
          id: "rule-leading-slash",
          sourceFileGlobPatterns: ["/Dockerfile"],
        },
      ];

      const results = await scanFiles(rules);

      expect(results).toEqual([]);
    });

    it("skips matches from absolute patterns pointing outside the workspace", async () => {
      const externalDir = await fs.realpath(
        await fs.mkdtemp(path.join(os.tmpdir(), "pulseowl-outside-")),
      );
      extraTempDirs.push(externalDir);

      const outsideFile = await createFile(
        externalDir,
        "Dockerfile",
        "FROM secret:latest\n",
      );

      const rules: ScanningRule[] = [
        {
          id: "rule-external-abs",
          sourceFileGlobPatterns: [outsideFile.replaceAll("\\", "/")],
        },
      ];

      const results = await scanFiles(rules);

      expect(results).toEqual([]);
      expect(core.warning).toHaveBeenCalledWith(
        expect.stringContaining("Skipping file outside workspace:"),
      );
    });

    it("skips symbolic links and symlinked directories escaping the workspace", async () => {
      const externalDir = await fs.realpath(
        await fs.mkdtemp(path.join(os.tmpdir(), "pulseowl-symlink-target-")),
      );
      extraTempDirs.push(externalDir);

      const internalTarget = await createFile(
        workspaceDir,
        "apps/api/Dockerfile",
        "FROM node:24\n",
      );
      await createFile(externalDir, "Dockerfile", "FROM secret\n");

      // Direct file symlink inside workspace
      await fs.symlink(
        internalTarget,
        path.join(workspaceDir, "Dockerfile.link"),
      );
      // Symlinked directory pointing outside workspace
      await fs.symlink(externalDir, path.join(workspaceDir, "escaped"));

      const rules: ScanningRule[] = [
        {
          id: "rule-symlinks",
          sourceFileGlobPatterns: [
            "Dockerfile.link",
            "escaped/Dockerfile",
            "apps/api/Dockerfile",
          ],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual(["apps/api/Dockerfile"]);
      expect(core.warning).toHaveBeenCalledWith(
        expect.stringContaining("Skipping symlink: Dockerfile.link"),
      );
      expect(core.warning).toHaveBeenCalledWith(
        expect.stringContaining(
          "Skipping path escaping workspace: escaped/Dockerfile",
        ),
      );
    });
  });

  describe("Default & dynamic ignores", () => {
    it("excludes node_modules and other base-ignored directories by default", async () => {
      await createFile(workspaceDir, "main.tf", "resource {}\n");
      await createFile(workspaceDir, "node_modules/pkg/main.tf", "ignored\n");
      await createFile(
        workspaceDir,
        "apps/web/node_modules/pkg/Dockerfile",
        "ignored\n",
      );
      await createFile(workspaceDir, "venv/lib/Dockerfile", "ignored\n");
      await createFile(workspaceDir, "__pycache__/Dockerfile", "ignored\n");
      await createFile(workspaceDir, "vendor/bundle/Dockerfile", "ignored\n");

      // Dot-prefixed ignored paths tested with explicit patterns so they aren't
      // skipped merely due to glob's default dot: false behavior
      await createFile(workspaceDir, ".git/config", "ignored\n");
      await createFile(workspaceDir, ".venv/pyvenv.cfg", "ignored\n");
      await createFile(workspaceDir, ".gradle/init.gradle", "ignored\n");
      await createFile(workspaceDir, ".idea/workspace.xml", "ignored\n");
      await createFile(workspaceDir, ".vscode/settings.json", "ignored\n");
      await createFile(workspaceDir, ".vs/config.json", "ignored\n");
      await createFile(workspaceDir, ".DS_Store", "ignored\n");

      const rules: ScanningRule[] = [
        {
          id: "rule-broad",
          sourceFileGlobPatterns: [
            "**/*.tf",
            "**/{Dockerfile,Containerfile}*",
            ".git/config",
            ".venv/pyvenv.cfg",
            ".gradle/init.gradle",
            ".idea/workspace.xml",
            ".vscode/settings.json",
            ".vs/config.json",
            "**/.DS_Store",
          ],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual(["main.tf"]);
    });

    it("auto-ignores Go vendor directories next to root and nested go.mod files", async () => {
      await createFile(workspaceDir, "go.mod", "module example.com/root\n");
      await createFile(workspaceDir, "Dockerfile", "FROM golang:1.24\n");
      await createFile(workspaceDir, "vendor/dep/Dockerfile", "ignored\n");

      await createFile(
        workspaceDir,
        "services/billing/go.mod",
        "module example.com/billing\n",
      );
      await createFile(
        workspaceDir,
        "services/billing/Dockerfile",
        "FROM golang:1.24\n",
      );
      await createFile(
        workspaceDir,
        "services/billing/vendor/dep/Dockerfile",
        "ignored\n",
      );

      // Non-Go directory named vendor should NOT be ignored
      await createFile(
        workspaceDir,
        "services/other/vendor/Dockerfile",
        "FROM alpine\n",
      );

      const rules: ScanningRule[] = [
        {
          id: "rule-docker",
          sourceFileGlobPatterns: ["**/{Dockerfile,Containerfile}*"],
        },
      ];

      const results = await scanFiles(rules);

      expect(sortedPaths(results)).toEqual([
        "Dockerfile",
        "services/billing/Dockerfile",
        "services/other/vendor/Dockerfile",
      ]);
    });
  });

  describe("Deduplication & hard limits", () => {
    it("deduplicates files matched by multiple rules and aggregates matchedRuleIds", async () => {
      const dockerContent = "FROM node:24-slim\n";
      await createFile(workspaceDir, "apps/api/Dockerfile", dockerContent);

      const rules: ScanningRule[] = [
        {
          id: "rule-all-docker",
          sourceFileGlobPatterns: ["**/{Dockerfile,Containerfile}*"],
        },
        {
          id: "rule-apps-docker",
          sourceFileGlobPatterns: ["apps/*/Dockerfile"],
        },
      ];

      const results = await scanFiles(rules);

      expect(results).toHaveLength(1);
      expect(results[0]).toEqual({
        path: "apps/api/Dockerfile",
        content: dockerContent,
        contentHash: await calculateSha256(dockerContent),
        matchedRuleIds: ["rule-all-docker", "rule-apps-docker"],
      });
    });

    it("throws ConfigurationError when matches exceed MAX_SCANNED_FILES", async () => {
      for (let i = 0; i <= MAX_SCANNED_FILES; i++) {
        await createFile(workspaceDir, `infra/file-${i}.tf`, `# file ${i}\n`);
      }

      const rules: ScanningRule[] = [
        {
          id: "rule-too-broad",
          sourceFileGlobPatterns: ["**/*.tf"],
        },
      ];

      await expect(scanFiles(rules)).rejects.toThrow(ConfigurationError);
    });
  });
});
