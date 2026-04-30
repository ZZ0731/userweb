# Prometheus + Alertmanager（二进制 + systemd）

本目录提供：与 Prometheus 对接的 Alertmanager、Webhook 通知到 `http://10.121.62.10:6002/api/alertmanager/alert`、Kafka consumergroup/topic 总 Lag 规则（>10000 持续 5 分钟）。

## 目录说明

| 路径 | 部署目标 |
|------|----------|
| `prometheus/prometheus.yml` | `/etc/prometheus/prometheus.yml` |
| `prometheus/rules/kafka_lag.yml` | `/etc/prometheus/rules/kafka_lag.yml` |
| `alertmanager/alertmanager.yml` | `/etc/alertmanager/alertmanager.yml` |
| `systemd/prometheus.service` | `/etc/systemd/system/prometheus.service` |
| `systemd/alertmanager.service` | `/etc/systemd/system/alertmanager.service` |

## 1. 系统用户与目录

```bash
sudo useradd --no-create-home --shell /usr/sbin/nologin prometheus 2>/dev/null || true
sudo mkdir -p /etc/prometheus/rules /etc/alertmanager /var/lib/prometheus /var/lib/alertmanager
sudo chown -R prometheus:prometheus /var/lib/prometheus /var/lib/alertmanager
```

## 2. 安装二进制

从官方 Release 下载与架构匹配的包，例如 Linux amd64：

- Prometheus: https://github.com/prometheus/prometheus/releases  
- Alertmanager: https://github.com/prometheus/alertmanager/releases  

```bash
# 示例版本号，请按实际替换
VER_P=3.0.1
VER_A=0.28.1
sudo tar xzf prometheus-*.linux-*.tar.gz -C /tmp
sudo tar xzf alertmanager-*.linux-*.tar.gz -C /tmp
sudo install -m 0755 /tmp/prometheus-*/prometheus /usr/local/bin/
sudo install -m 0755 /tmp/prometheus-*/promtool /usr/local/bin/
sudo install -m 0755 /tmp/alertmanager-*/alertmanager /usr/local/bin/
sudo install -m 0755 /tmp/alertmanager-*/amtool /usr/local/bin/
```

## 3. 拷贝配置与本仓库文件

```bash
sudo cp prometheus/prometheus.yml /etc/prometheus/
sudo cp prometheus/rules/kafka_lag.yml /etc/prometheus/rules/
sudo cp alertmanager/alertmanager.yml /etc/alertmanager/
sudo cp systemd/prometheus.service systemd/alertmanager.service /etc/systemd/system/
sudo chown root:root /etc/prometheus/prometheus.yml /etc/prometheus/rules/*.yml
sudo chown root:root /etc/alertmanager/alertmanager.yml
sudo chmod 0644 /etc/prometheus/prometheus.yml /etc/prometheus/rules/*.yml /etc/alertmanager/alertmanager.yml
```

若 Alertmanager 不在本机，修改 `prometheus.yml` 中 `alerting.alertmanagers[0].static_configs.targets` 为实际 `host:9093`。

## 4. 规则与 Grafana 变量

规则等价于：`sum(kafka_consumergroup_lag{instance="kafka-prod",topic=~".+"}) by (consumergroup, topic) > 10000`，`for: 5m`。

- `instance`：与 `scrape_configs` 里 `labels.instance` 一致；若你环境 series 上 `instance` 为 `host:port`，在 Prometheus **Graph** 中查询 `kafka_consumergroup_lag` 确认后改 `kafka_lag.yml`。
- `topic`：当前为全部非空 topic（`.+`）。若需与 Grafana 一致，将 `topic=~".+"` 改为例如 `topic=~"prefix_.*"`。

修改规则后：

```bash
sudo promtool check rules /etc/prometheus/rules/kafka_lag.yml
curl -X POST http://127.0.0.1:9090/-/reload   # 需 prometheus 启用 --web.enable-lifecycle
# 或: sudo systemctl reload prometheus
```

## 5. Webhook 对接说明

Alertmanager 默认发送 **Prometheus Alertmanager Webhook v1** JSON（`version`, `groupKey`, `status`, `receiver`, `groupLabels`, `commonLabels`, `commonAnnotations`, `externalURL`, `alerts` 等）。

若 `10.121.62.10:6002` 要求其它 JSON 结构，需在该服务前增加适配层，或改用支持自定义模板的转发组件；本仓库按标准 Webhook 配置。

可选：在 `alertmanager.yml` 的 `webhook_configs` 下增加 `http_config.basic_auth` / `bearer_token` 等（见 [Alertmanager 配置](https://prometheus.io/docs/alerting/latest/configuration/)）。

## 6. 启动与开机自启

**先起 Alertmanager，再起 Prometheus**（同机时 unit 已写 `After=alertmanager.service`）。

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now alertmanager
sudo systemctl enable --now prometheus
sudo systemctl status alertmanager prometheus
```

- Prometheus UI: `http://<主机>:9090` → Status → Rules / Alerts  
- Alertmanager UI: `http://<主机>:9093`  

## 7. 校验

```bash
curl -s http://127.0.0.1:9090/api/v1/rules | head
curl -s http://127.0.0.1:9093/api/v2/status
```

在 Prometheus 中手动对某条告警做 **Alertmanager → firing** 路径验证时，可用 **Alerts → 点击告警 → Send test alert**（若版本支持）或临时降低阈值触发。
