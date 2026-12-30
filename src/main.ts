import '@fontsource-variable/rubik/wght.css';
import './styles/base.css';
import './styles/board.css';
import './styles/panels.css';
import { detectLang, setLang } from './i18n';
import { App } from './ui/app';

setLang(detectLang());
new App(document.getElementById('app')!);
