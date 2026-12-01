import { render } from 'solid-js/web';
import { DeckApp } from './App';
import '../studio/style.css';
import './style.css';
render(() => <DeckApp/>, document.getElementById('root')!);
