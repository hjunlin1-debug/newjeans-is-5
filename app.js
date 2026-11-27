import {create} from './studio-entry.js?v=newjeans-assets-1';
create().catch(error=>document.querySelector('#status').textContent='工作室打开失败：'+error.message);