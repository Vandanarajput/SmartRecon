import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { getInitialTheme, applyTheme } from './ThemeToggle.jsx';
import './styles.css';

applyTheme(getInitialTheme());

const root = createRoot(document.getElementById('root'));
root.render(<App />);
