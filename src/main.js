import './styles.css';
import { GameEngine } from './game/engine.js';

const viewport = document.getElementById('viewport');
window.__ALA10__ = new GameEngine(viewport);
