---
title: Lộ trình học Java Core
sidebar_label: Lộ trình
description: Lộ trình 12 giai đoạn để hiểu bản chất Java Core, tổng hợp và chắt lọc từ loạt bài Java của Jakob Jenkov.
tags: [java-core, roadmap]
---

# Lộ trình học Java Core

Lộ trình này được chắt lọc từ toàn bộ các loạt bài Java trên [jenkov.com](https://jenkov.com/tutorials/java/index.html), sắp xếp lại theo thứ tự **từ nền tảng đến chuyên sâu**, và bổ sung những phần mà phỏng vấn backend 1–2 năm hay hỏi nhưng tài liệu gốc chưa có (type erasure, `CompletableFuture`, cách `HashMap` hoạt động bên trong...).

Mục tiêu không phải là học thuộc API, mà là **hiểu tại sao Java hoạt động như vậy**. Khi hiểu bản chất, bạn trả lời được cả những câu hỏi chưa từng gặp.

## Bản đồ lộ trình

```mermaid
flowchart TB
  A[1. Nền tảng ngôn ngữ] --> B[2. OOP]
  B --> C[3. Exception]
  B --> D[4. Generics]
  D --> E[5. Collections]
  E --> F[6. Lập trình hàm & Stream]
  C --> G[7. Concurrency]
  F --> G
  E --> H[8. IO & NIO]
  B --> I[9. Date & Time]
  B --> J[10. Reflection]
  C --> K[11. JDBC]
  A --> L[12. Regex, Logging, JSON]
```

## Các giai đoạn

| # | Giai đoạn | Nội dung chính | Mức độ hỏi phỏng vấn | Thời gian gợi ý |
|---|---|---|---|---|
| 1 | [Nền tảng ngôn ngữ](./01-nen-tang/01-jvm-jdk-jre.md) | JVM, kiểu dữ liệu, String, class/object | ⭐⭐⭐ Rất hay hỏi | 1 tuần |
| 2 | [OOP](./02-oop/01-encapsulation.md) | 4 tính chất, interface vs abstract class | ⭐⭐⭐ Rất hay hỏi | 3–4 ngày |
| 3 | [Exception](./03-exception/01-try-catch-finally.md) | try-catch-finally, checked vs unchecked | ⭐⭐⭐ Rất hay hỏi | 2 ngày |
| 4 | [Generics](./04-generics/01-generic-class-method.md) | Generic class/method, wildcard, type erasure | ⭐⭐ Hay hỏi | 2 ngày |
| 5 | [Collections](./05-collections/01-tong-quan.md) | List, Set, Map, HashMap internals, equals/hashCode | ⭐⭐⭐ Rất hay hỏi | 1 tuần |
| 6 | [Lập trình hàm & Stream](./06-functional/01-nguyen-ly.md) | Lambda, functional interface, Stream API | ⭐⭐⭐ Rất hay hỏi | 4–5 ngày |
| 7 | [Concurrency](./07-concurrency/01-thread-co-ban.md) | Thread, JMM, synchronized/volatile, ExecutorService | ⭐⭐⭐ Rất hay hỏi | 1,5 tuần |
| 8 | [IO & NIO](./08-io-nio/01-io-tong-quan.md) | Byte/char stream, buffer, NIO | ⭐ Thỉnh thoảng | 2–3 ngày |
| 9 | [Date & Time](./09-date-time/01-legacy-vs-java-time.md) | `java.time`, múi giờ | ⭐⭐ Hay gặp khi làm thật | 1 ngày |
| 10 | [Reflection](./10-reflection/01-reflection-co-ban.md) | Reflection, dynamic proxy | ⭐⭐ Hay hỏi (liên quan Spring) | 2 ngày |
| 11 | [JDBC](./11-jdbc/01-jdbc-co-ban.md) | PreparedStatement, transaction | ⭐⭐ Hay hỏi | 2 ngày |
| 12 | [Regex, Logging, JSON](./12-khac/01-regex.md) | Công cụ dùng hằng ngày | ⭐ Thỉnh thoảng | 2 ngày |

Nếu thời gian gấp, ưu tiên các giai đoạn ⭐⭐⭐ trước: **1 → 2 → 3 → 5 → 6 → 7**.

## Mỗi bài được viết theo cùng một khung

1. **Câu hỏi phỏng vấn thường gặp**: đọc trước để biết mình cần trả lời được gì.
2. **Bản chất**: giải thích cơ chế bên dưới, không chỉ cú pháp.
3. **Code minh họa**: mọi đoạn code có hàm `main` đều đã được chạy thử với Java 21.
4. **Bẫy thường gặp**: những chỗ người phỏng vấn hay "gài".
5. **Tự kiểm tra**: câu hỏi có đáp án giấu sẵn, tự trả lời trước rồi mới mở ra xem.
6. **Tóm tắt 30 giây**: câu trả lời ngắn gọn để nói khi đi phỏng vấn.

## Cách học hiệu quả

- **Đọc phần câu hỏi trước**, thử tự trả lời, rồi mới đọc bài. Chỗ nào không trả lời được chính là chỗ cần học.
- **Gõ lại code và sửa thử**: đổi một dòng, đoán kết quả trước khi chạy.
- **Ôn lại bằng phần "Tự kiểm tra"** sau 1 ngày, 3 ngày và 1 tuần.
- **Nói thành tiếng phần "Tóm tắt 30 giây"** như đang ngồi phỏng vấn.

:::note[Về nguồn]
Nội dung được viết lại theo cách hiểu riêng, không dịch nguyên văn. Mỗi bài đều có mục **Nguồn tham khảo** dẫn tới bài gốc của Jakob Jenkov để bạn đọc sâu hơn.
:::
