import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { escapeHtml } from '../../src/services/exportService';
import { authenticateCloudManager } from '../../src/services/supabaseService';

const projectRoot = path.resolve(__dirname, '../..');

function collectFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(full));
    } else if (/\.(ts|tsx|js|jsx|sql)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('Security Hardening v2 Regression Tests', () => {
  test('S1: hardcoded backdoor master key is completely absent from src/ and SQL migrations', () => {
    const srcFiles = collectFiles(path.join(projectRoot, 'src'));
    const sqlFiles = collectFiles(path.join(projectRoot, 'supabase'));
    for (const file of [...srcFiles, ...sqlFiles]) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Hardcoded master key found in ${file}`).not.toContain('NicoraMaster2026!');
    }
  });

  test('S2: authenticateCloudManager rejects legacy hardcoded master key', async () => {
    const res = await authenticateCloudManager('vittore@nicora.eu', 'NicoraMaster2026!');
    expect(res.success).toBe(false);
  });

  test('S3: escapeHtml neutralizes XSS payloads in printable exports', () => {
    const payload = `<script>alert("xss")</script>'&`;
    const escaped = escapeHtml(payload);
    expect(escaped).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;&#39;&amp;');
    expect(escaped).not.toContain('<script>');
  });

  test('S4: vercel.json CSP disallows unsafe-inline scripts and frames', () => {
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(projectRoot, 'vercel.json'), 'utf8'));
    const cspHeader = vercelConfig.headers
      .flatMap((h: any) => h.headers)
      .find((h: any) => h.key === 'Content-Security-Policy');
    expect(cspHeader).toBeDefined();
    expect(cspHeader.value).toContain("script-src 'self';");
    expect(cspHeader.value).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(cspHeader.value).toContain("frame-ancestors 'none'");
  });

  test('S5: Supabase migration v2 enforces bcrypt hashing, GDPR RLS isolation, and colleague auth', () => {
    const sql = fs.readFileSync(
      path.join(projectRoot, 'supabase', 'migration_security_hardening.sql'),
      'utf8'
    );
    // No public SELECT USING (true) on sensitive tables
    expect(sql).not.toMatch(/CREATE POLICY[^\n]*\nON employees FOR SELECT USING \(true\)/i);
    expect(sql).not.toMatch(/CREATE POLICY[^\n]*\nON shifts FOR SELECT USING \(true\)/i);
    expect(sql).not.toMatch(/CREATE POLICY[^\n]*\nON shift_requests FOR SELECT USING \(true\)/i);
    // No unauthenticated INSERT on shift_requests
    expect(sql).not.toMatch(/CREATE POLICY[^\n]*\nON shift_requests\s+FOR INSERT/i);
    // Bcrypt hashing enabled
    expect(sql).toContain("extensions.gen_salt('bf'");
    expect(sql).toContain('extensions.crypt(');
    // Authenticated RPCs present
    expect(sql).toContain('CREATE OR REPLACE FUNCTION authenticate_employee(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION get_authenticated_shifts(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION get_authenticated_requests(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION create_shift_request_secure(');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION logout_session(');
    // Colleague identity check enforced in update_shift_request_secure
    expect(sql).toContain('v_authorized_colleague');
  });
});
