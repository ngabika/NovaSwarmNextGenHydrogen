import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';
import { AppDrawer } from '../src/components/AppDrawer';
import { BottomNavBar, DEFAULT_BOTTOM_BAR_MENUS } from '../src/components/BottomNavBar';
import { FEATURE_MANIFEST, MAIN_MENUS } from '../src/featureManifest';

describe('New Navigation Shell (AppDrawer + BottomNavBar)', () => {
  it('renders BottomNavBar with 5 accessible touch-friendly items and safe-area class', () => {
    const html = renderToStaticMarkup(
      React.createElement(BottomNavBar, {
        activeMainMenu: 'today',
        onSelectMenu: () => {},
      })
    );
    assert.ok(html.includes('data-testid="bottom-nav-bar"'));
    assert.ok(html.includes('safe-area-inset-bottom'));
    assert.ok(html.includes('min-h-[52px]'));
    assert.equal(DEFAULT_BOTTOM_BAR_MENUS.length, 5);
    for (const id of DEFAULT_BOTTOM_BAR_MENUS) {
      assert.ok(html.includes(`data-testid="bottom-nav-${id}"`), `Missing bottom nav button ${id}`);
    }
  });

  it('renders AppDrawer with all MAIN_MENUS groups, search, modules, settings, password status, and emergency stop', () => {
    const html = renderToStaticMarkup(
      React.createElement(AppDrawer, {
        open: true,
        pinned: false,
        onClose: () => {},
        onTogglePin: () => {},
        activeMainMenu: 'today',
        activeView: 'overview',
        favoriteIds: [FEATURE_MANIFEST[0].id],
        recentIds: [FEATURE_MANIFEST[1].id],
        pendingApprovalsCount: 2,
        passwordConfigured: true,
        lockdownActive: false,
        onNavigateEntry: () => {},
        onOpenModules: () => {},
        onOpenSettings: () => {},
        onEmergencyStop: () => {},
      })
    );
    assert.ok(html.includes('data-testid="app-drawer"'));
    assert.ok(html.includes('data-testid="drawer-search"'));
    assert.ok(html.includes('Kedvencek'));
    assert.ok(html.includes('Legutóbb használtak'));
    assert.ok(html.includes('2 jóváhagyás'));
    assert.ok(html.includes('Vészleállítás'));
    assert.ok(html.includes('Jelszó: beállítva'));
    for (const menu of MAIN_MENUS) {
      assert.ok(
        html.includes(`data-testid="drawer-group-${menu.id}"`),
        `Missing drawer group ${menu.id}`
      );
    }
    // Verify today group (open by default) renders its manifest items
    const todayItems = FEATURE_MANIFEST.filter((e) => e.mainMenu === 'today');
    assert.ok(todayItems.length > 0);
    for (const item of todayItems) {
      assert.ok(
        html.includes(`data-testid="drawer-item-${item.id}"`),
        `Missing drawer item ${item.id}`
      );
    }
  });
});
