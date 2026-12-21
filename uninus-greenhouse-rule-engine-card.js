/* UNiNUS Greenhouse Rule Engine Card v0.1.0 | MIT */
var s="uninus-greenhouse-rule-engine-card";function i(n){let e=n&&typeof n=="object"?n:{};return{type:e.type||s,entry_id:typeof e.entry_id=="string"?e.entry_id:"",entry_title:typeof e.entry_title=="string"?e.entry_title:""}}var t="uninus-greenhouse-rule-engine-card",o=class extends HTMLElement{setConfig(e){this._config=i(e),this._render()}set hass(e){this._hass=e}connectedCallback(){this._render()}_render(){this.shadowRoot||this.attachShadow({mode:"open"}),this.shadowRoot.innerHTML=`
      <div style="padding:14px">
        <strong>UNiNUS \u6EAB\u5BA4\u898F\u5247\u5F15\u64CE\u5361\u7247</strong>
        <div style="opacity:.7;font-size:13px;margin-top:6px">
          \u5361\u7247 UI \u5EFA\u8A2D\u4E2D\uFF08M3-B\uFF09\u2014\u2014\u6574\u5408\u7AEF\u5DF2\u5C31\u7DD2\uFF0C\u9019\u88E1\u5373\u5C07\u5B8C\u6574\u5448\u73FE\u7FA4\u7D44\u3001\u898F\u5247\u93C8\u3001\u9580\u6ABB\u503C\u8207\u7D00\u9304\u3002
        </div>
      </div>`}static getStubConfig(){return{type:`custom:${t}`}}};customElements.get(t)||customElements.define(t,o);window.customCards=window.customCards||[];var r=`custom:${t}`;window.customCards.some(n=>n.type===r)||window.customCards.push({type:r,name:"UNiNUS Greenhouse Rule Engine",description:"\u6EAB\u5BA4\u898F\u5247\u5F15\u64CE\u7BA1\u7406\u5361\u7247\uFF1A\u7FA4\u7D44\u3001\u898F\u5247\u93C8\u3001\u9580\u6ABB\u503C\u3001\u7D00\u9304\u3001dry-run\u3001\u532F\u51FA\uFF0F\u532F\u5165"});
