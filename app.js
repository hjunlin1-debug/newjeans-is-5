import {create} from './studio-entry.js?v=hover-position-2';
create().catch(error=>document.querySelector('#status').textContent='工作室打开失败：'+error.message);
