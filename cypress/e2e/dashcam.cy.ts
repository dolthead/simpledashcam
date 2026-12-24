// Needs a camera. For a fake one:
//   ELECTRON_EXTRA_LAUNCH_ARGS=--use-fake-device-for-media-stream pnpm test.e2e
// with `pnpm dev` running.
const open = (path = '/', { empty = false } = {}) =>
  cy.visit(path, {
    onBeforeLoad(win) {
      // Clips otherwise carry over between tests.
      if (empty) win.indexedDB.deleteDatabase('wdashcam');
      win.sessionStorage.setItem('wdashcam.installDismissed', '1');
      win.localStorage.setItem('wdashcam.settings', JSON.stringify({ clipSeconds: 2, maxClips: 3 }));
    },
  });

describe('dash cam', () => {
  it('prompts to install when running in a browser tab', () => {
    cy.visit('/');
    cy.contains('Install Dash Cam').should('be.visible');
    cy.contains('ion-button', 'Not now').click();
    cy.contains('Install Dash Cam').should('not.exist');
  });

  it('records, rotates, locks and plays back clips', () => {
    open();
    cy.location('pathname').should('eq', '/record');
    cy.get('[data-testid="record"]').click();
    cy.get('[data-testid="rec-status"]').should('be.visible');
    cy.get('[data-testid="lock-current"]').click().should('contain', 'Locked');
    // Long enough for more clips than the limit of 3.
    cy.wait(11000);
    cy.get('[data-testid="record"]').click();
    cy.get('[data-testid="rec-status"]').should('not.exist');

    cy.get('ion-tab-button[tab="gallery"]').click();
    // 3 rotating clips plus the locked one.
    cy.get('[data-testid="clip"]').should('have.length', 4);
    cy.contains('4 clips · 1 locked');

    cy.get('[data-testid="clip"]').first().click();
    cy.get('ion-modal video', { timeout: 10000 }).should(($v) => {
      const video = $v[0] as HTMLVideoElement;
      expect(video.videoWidth).to.be.greaterThan(0);
    });
    cy.contains('ion-modal ion-button', 'Save to device').click();
  });

  it('flips the camera, continuing to record in a new clip', () => {
    open();
    cy.get('[data-testid="record"]').click();
    cy.get('[data-testid="rec-status"]').should('be.visible');
    cy.wait(1000);
    cy.get('[data-testid="flip"]').click();
    cy.get('[data-testid="rec-status"]').should('be.visible');
    cy.window().its('localStorage').invoke('getItem', 'wdashcam.settings').should('contain', '"camera":"user"');
    cy.get('[data-testid="record"]').click();
    cy.get('ion-tab-button[tab="gallery"]').click();
    cy.get('[data-testid="clip"]').should('have.length.at.least', 2);
  });

  it('recovers the clip being recorded when the app is closed without warning', () => {
    open('/', { empty: true });
    cy.get('[data-testid="record"]').click();
    cy.get('[data-testid="rec-status"]').should('be.visible');
    cy.window().then((win) => {
      // As if the app were killed: the recording is never stopped or finished.
      win.MediaRecorder.prototype.stop = () => {};
    });
    cy.wait(3500);
    cy.reload();
    cy.get('ion-tab-button[tab="gallery"]').click();
    cy.get('[data-testid="clip"]').should('have.length', 1).click();
    cy.get('ion-modal video', { timeout: 10000 }).should(($v) => {
      const video = $v[0] as HTMLVideoElement;
      expect(video.videoWidth).to.be.greaterThan(0);
    });
  });

  it('shows settings', () => {
    open('/settings');
    cy.contains('Highest available');
    cy.contains('3 clips need about');
  });
});
