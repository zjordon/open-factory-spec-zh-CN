# Webhook（`webhooks/<name>.yaml`）

**Webhook** 用来登记自定义的第三方事件来源（例如 Sentry、PagerDuty、Vercel 或内部的 CI），让 [`automations`](./automations.md) 可以对经过身份验证的入站投递采取行动。

- **路径：**`webhooks/<name>.yaml`
- **Schema：**[`schemas/webhook.schema.json`](../schemas/webhook.schema.json)
- **规范：**[`SPEC.md` §5.6](../SPEC.md#56-webhooks-webhooksnameyaml)

---

## 示例

```yaml
authMode: signature
signatureScheme: sentry
secretName: SENTRY_WEBHOOK_SECRET
deliveryIdHeader: Sentry-Hook-Resource
enabled: true
```

---

## 概览

- **经过身份验证的入口：**支持 bearer 令牌头、URL 令牌和密码学意义上的请求签名，让不受信任的流量在到达任何 worker 之前就被拒绝。
- **不内嵌机密：**webhook 文件只按名称引用一个托管的机密，而不是把令牌或签名密钥存进仓库。

## 延伸阅读

关于 Warp Factories 里支持的签名方案和端到端的配置指南，请看 Warp 文档中的[用自定义 webhook 触发 automation](https://docs.warp.dev/factories/webhooks/)。
