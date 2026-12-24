import React from 'react';
import { render } from '@testing-library/react';
import App from './App';

test('renders without crashing', () => {
  // jsdom can't present Ionic overlays.
  sessionStorage.setItem('wdashcam.installDismissed', '1');
  const { baseElement } = render(<App />);
  expect(baseElement).toBeDefined();
});
