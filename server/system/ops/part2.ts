import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import cron, { type ScheduledTask } from 'node-cron';
import type {
  BackupPoint,
  CronTask,
  HardwareMetrics,
  OtaVersionStatus,
  UptimeTarget,
} from '../../../shared/types';
import { appendAuditLog, getState, updateState, verifyAuditLogChain } from '../../state/store';
import {
  cachedOtaStatus,
  createBackupPoint,
  evaluateOtaSignaturePolicy,
  scheduledCronJobs,
} from './part1';

export function getOtaGitDiff(): {
  hasGitRepo: boolean;
  repoSlug: string;
  commitsBehind: number;
  stat: string;
  diff: string;
  message: string;
} {
  const repoSlug =
    getState().settings.otaRepoSlug?.trim() ||
    process.env.NOVASWARM_OTA_REPO ||
    'ngabika/NovaSwarmNextGenHydrogen';
  const hasGitRepo = fs.existsSync(path.join(process.cwd(), '.git'));
  if (!hasGitRepo) {
    return {
      hasGitRepo: false,
      repoSlug,
      commitsBehind: 0,
      stat: '',
      diff: '',
      message: `Nincs helyi .git tároló ebben a munkakönyvtárban. Éles Linux szerveren a "git clone https://github.com/${repoSlug}.git" telepítés után itt látható a távoli diff.`,
    };
  }

  try {
    execFileSync('git', ['fetch', '--quiet', '--tags', 'origin'], {
      cwd: process.cwd(),
      timeout: 8000,
      stdio: 'ignore',
      shell: false,
    });
    const behind = Number(
      execFileSync('git', ['rev-list', '--count', 'HEAD..origin/main'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        shell: false,
      }).trim() || 0
    );
    const stat = execFileSync('git', ['diff', '--stat', 'HEAD..origin/main'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      shell: false,
    }).trim();
    const diff = execFileSync('git', ['diff', 'HEAD..origin/main'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      shell: false,
    }).slice(0, 8000);
    return {
      hasGitRepo: true,
      repoSlug,
      commitsBehind: behind,
      stat,
      diff,
      message:
        behind > 0
          ? `${behind} új commit érhető el a GitHubról.`
          : 'A helyi tároló naprakész az origin/main ággal.',
    };
  } catch (err) {
    return {
      hasGitRepo: true,
      repoSlug,
      commitsBehind: 0,
      stat: '',
      diff: '',
      message: `Git diff lekérés sikertelen: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function applyOtaUpdate(): {
  ok: boolean;
  rolledBack: boolean;
  backupId?: string;
  previousCommit?: string;
  newCommit?: string;
  signatureVerified?: boolean;
  message: string;
} {
  const backup = createBackupPoint();
  const repoSlug =
    getState().settings.otaRepoSlug?.trim() ||
    process.env.NOVASWARM_OTA_REPO ||
    'ngabika/NovaSwarmNextGenHydrogen';
  const hasGitRepo = fs.existsSync(path.join(process.cwd(), '.git'));

  if (!hasGitRepo) {
    return {
      ok: false,
      rolledBack: false,
      backupId: backup.id,
      message: `Biztonsági mentés elkészült (${backup.fileName}), de ebben a környezetben nincs .git tároló. Éles szerveren futtasd: git clone https://github.com/${repoSlug}.git && cd NovaSwarmNextGenHydrogen && bash install.sh`,
    };
  }

  let prevCommit = '';
  try {
    prevCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      shell: false,
    }).trim();
  } catch {
    prevCommit = '';
  }

  let signatureVerified = false;
  try {
    execFileSync('git', ['fetch', '--tags', 'origin', 'main'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 30000,
      shell: false,
    });
    const sigPolicy = evaluateOtaSignaturePolicy();
    if (sigPolicy.signatureVerificationActive) {
      execFileSync('git', ['verify-commit', 'FETCH_HEAD'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 10000,
        shell: false,
      });
      signatureVerified = true;
    }
    execFileSync('git', ['pull', '--ff-only', 'origin', 'main'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 30000,
      shell: false,
    });
    try {
      execFileSync('npm', ['ci', '--no-audit', '--no-fund'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 90000,
        shell: false,
      });
    } catch {
      execFileSync('npm', ['install', '--no-audit', '--no-fund', '--legacy-peer-deps'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 90000,
        shell: false,
      });
    }
    execFileSync('npm', ['run', 'lint'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 60000,
      shell: false,
    });
    execFileSync('npm', ['run', 'build'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 90000,
      shell: false,
    });
    const newCommit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      shell: false,
    }).trim();
    const now = new Date().toISOString();
    if (cachedOtaStatus) {
      cachedOtaStatus.autoUpdatedAt = now;
      cachedOtaStatus.updateAvailable = false;
      cachedOtaStatus.localCommit = newCommit;
    }
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'ota-updater',
      sourceAgentName: 'GitHub OTA Frissítő',
      message: `Sikeres GitHub OTA frissítés (${repoSlug}): ${prevCommit.slice(0, 7)} -> ${newCommit} (GPG aláírás: ${signatureVerified ? 'igazolva' : 'aláíratlan'})`,
      verifiedExecution: true,
    });
    return {
      ok: true,
      rolledBack: false,
      backupId: backup.id,
      previousCommit: prevCommit.slice(0, 7),
      newCommit,
      signatureVerified,
      message: `Sikeres frissítés (${prevCommit.slice(0, 7)} -> ${newCommit}) és build ellenőrzés. Újraindítás ajánlott a friss kód betöltéséhez.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (prevCommit && /^[0-9a-f]{7,40}$/i.test(prevCommit.trim())) {
      try {
        execFileSync('git', ['reset', '--hard', prevCommit.trim()], {
          cwd: process.cwd(),
          stdio: 'ignore',
          timeout: 15000,
        });
        execFileSync('npm', ['run', 'build'], {
          cwd: process.cwd(),
          stdio: 'ignore',
          timeout: 60000,
        });
      } catch {
        // rollback best effort
      }
    }
    appendAuditLog({
      type: 'system',
      sourceAgentId: 'ota-updater',
      sourceAgentName: 'GitHub OTA Frissítő',
      message: `OTA frissítés sikertelen, visszaállítva (${prevCommit.slice(0, 7)}): ${msg}`,
      verifiedExecution: true,
    });
    return {
      ok: false,
      rolledBack: Boolean(prevCommit),
      backupId: backup.id,
      previousCommit: prevCommit.slice(0, 7),
      message: `Frissítés sikertelen — automatikus Git rollback végrehajtva: ${msg}`,
    };
  }
}

export function speakOnHostSpeaker(text: string): {
  launched: boolean;
  engine?: string;
  reason?: string;
} {
  const state = getState();
  if (!state.settings.ttsHostSpeakerEnabled) {
    return { launched: false, reason: 'Gazdagép hangszóró TTS kikapcsolva' };
  }
  const clean = text.replace(/[^\p{L}\p{N}\s.,!?-]/gu, ' ').slice(0, 400);
  const lang = /^[a-z]{2}(?:-[a-zA-Z0-9]+)?$/.test(state.settings.language)
    ? state.settings.language
    : 'hu';
  const rawPiper = state.settings.piperTtsBinary?.trim() || 'piper';
  const safePiperBin = /^[a-zA-Z0-9_./-]+$/.test(rawPiper) ? rawPiper : null;

  /** Ú46: Try neural Piper TTS first if available on host without shell interpolation */
  if (safePiperBin) {
    try {
      execFileSync('which', [safePiperBin], { stdio: 'ignore' });
      const piper = spawn(safePiperBin, ['--output-raw'], {
        stdio: ['pipe', 'pipe', 'ignore'],
      });
      const aplay = spawn('aplay', ['-r', '22050', '-f', 'S16_LE', '-t', 'raw', '-'], {
        detached: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
      piper.stdout?.pipe(aplay.stdin);
      piper.stdin?.end(clean);
      aplay.unref();
      return { launched: true, engine: 'piper' };
    } catch {
      // Fallback to espeak-ng
    }
  }

  try {
    const child = spawn('espeak-ng', ['-v', lang, clean], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return { launched: true, engine: 'espeak-ng' };
  } catch {
    return { launched: false, reason: 'Sem piper, sem espeak-ng nem található a gazdagépen' };
  }
}

export function registerCronTask(task: CronTask, onTrigger: (t: CronTask) => Promise<void>): void {
  const existing = scheduledCronJobs.get(task.id);
  if (existing) {
    existing.stop();
    scheduledCronJobs.delete(task.id);
  }
  if (!task.enabled || !cron.validate(task.cronExpression)) return;

  const job = cron.schedule(task.cronExpression, () => {
    void onTrigger(task);
  });
  scheduledCronJobs.set(task.id, job);
}

export function stopAllCronTasks(): void {
  for (const job of scheduledCronJobs.values()) {
    job.stop();
  }
  scheduledCronJobs.clear();
}

/**
 * External Audit Chain Anchor: sends the current HMAC-SHA256 head-hash once per day
 * to the configured Telegram chat so retrospective local rewriting is detectable.
 */
export async function maybeSendDailyAuditAnchorToTelegram(
  sender?: (text: string) => Promise<void>,
  opts?: { force?: boolean }
): Promise<{ sent: boolean; headHash: string; count: number; reason?: string }> {
  const state = getState();
  const today = new Date().toISOString().slice(0, 10);
  const lastChained = [...state.auditLogs].reverse().find((x) => Boolean(x.hash));
  const headHash = lastChained?.hash || state.auditChainAnchor?.prevHash || 'GENESIS';
  const count = state.auditLogs.length;

  if (!opts?.force) {
    if (!state.settings.sendAuditAnchorToTelegram && !state.settings.totalAutonomyEnabled) {
      return { sent: false, headHash, count, reason: 'Kikapcsolva' };
    }
    if (state.settings.lastAuditAnchorSentDate === today) {
      return { sent: false, headHash, count, reason: 'Ma már elküldve' };
    }
  }

  const chain = verifyAuditLogChain();
  const msg =
    `🔐 NovaSwarm Napi Audit Fej-Hash Horgony (${today})\n` +
    `Bejegyzések: ${count} db · Lánc sértetlensége: ${chain.valid ? 'ÉP ✅' : 'SÉRÜLT ⚠️'}\n` +
    `Fej-hash (HMAC-SHA256): ${headHash}`;

  const sendFn =
    sender ||
    (async (text: string) => {
      const m = await import('../../telegram/bot');
      await m.sendTelegramMessage(text);
    });

  await sendFn(msg);

  updateState((s) => {
    s.settings.lastAuditAnchorSentDate = today;
  });
  appendAuditLog({
    type: 'security',
    sourceAgentId: 'audit-anchor',
    sourceAgentName: 'Külső Audit Horgony',
    message: `Napi audit fej-hash Telegramra küldve (${today}): ${headHash.slice(0, 16)}...`,
    verifiedExecution: true,
    metadata: { headHash, count, valid: chain.valid },
  });
  return { sent: true, headHash, count };
}
