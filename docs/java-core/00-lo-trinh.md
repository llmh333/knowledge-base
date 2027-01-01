---
title: Lộ trình học Java Core
sidebar_label: Lộ trình
description: Lộ trình 13 phần để hiểu bản chất Java Core, tổng hợp và chắt lọc từ loạt bài Java của Jakob Jenkov.
tags: [java-core, roadmap]
---

# Lộ trình học Java Core

Lộ trình này được chắt lọc từ toàn bộ các loạt bài Java trên [jenkov.com](https://jenkov.com/tutorials/java/index.html), sắp xếp lại theo thứ tự **từ nền tảng đến chuyên sâu**, và bổ sung những phần mà người làm backend 1–2 năm cần nắm nhưng tài liệu gốc chưa có (type erasure, `CompletableFuture`, cách `HashMap` hoạt động bên trong...).

Mục tiêu không phải là học thuộc API, mà là **hiểu tại sao Java hoạt động như vậy**. Khi hiểu bản chất, bạn trả lời được cả những câu hỏi chưa từng gặp.

## Bản đồ lộ trình

```mermaid
flowchart TB
  A[1. Nền tảng ngôn ngữ] --> M[2. Bộ nhớ JVM]
  M --> B[3. OOP]
  B --> C[4. Exception]
  B --> D[5. Generics]
  D --> E[6. Collections]
  E --> F[7. Lập trình hàm & Stream]
  C --> G[8. Concurrency]
  F --> G
  M --> G
  E --> H[9. IO & NIO]
  B --> I[10. Date & Time]
  B --> J[11. Reflection]
  C --> K[12. JDBC]
  A --> L[13. Regex, Logging, JSON]
```

## Các phần

| # | Phần | Nội dung chính | Mức độ quan trọng | Thời gian gợi ý |
|---|---|---|---|---|
| 1 | [Nền tảng ngôn ngữ](./01-nen-tang/01-jvm-jdk-jre.md) | JVM, kiểu dữ liệu, String, class/object | ⭐⭐⭐ Rất quan trọng | 1,5 tuần |
| 2 | [Bộ nhớ JVM](./02-bo-nho-jvm/01-bo-cuc-bo-nho-jvm.md) | Stack, heap, metaspace, stack frame, Garbage Collection, memory leak | ⭐⭐⭐ Rất quan trọng | 4–5 ngày |
| 3 | [OOP](./03-oop/01-encapsulation.md) | 4 tính chất, interface vs abstract class | ⭐⭐⭐ Rất quan trọng | 4–5 ngày |
| 4 | [Exception](./04-exception/01-try-catch-finally.md) | try-catch-finally, checked vs unchecked | ⭐⭐⭐ Rất quan trọng | 3 ngày |
| 5 | [Generics](./05-generics/01-generic-class-method.md) | Generic class/method, wildcard, type erasure | ⭐⭐ Quan trọng | 3 ngày |
| 6 | [Collections](./06-collections/01-tong-quan.md) | List, Set, Map, HashMap internals, equals/hashCode | ⭐⭐⭐ Rất quan trọng | 1,5 tuần |
| 7 | [Lập trình hàm & Stream](./07-functional/01-nguyen-ly.md) | Lambda, functional interface, Stream API | ⭐⭐⭐ Rất quan trọng | 1 tuần |
| 8 | [Concurrency](./08-concurrency/01-thread-co-ban.md) | Thread, JMM, synchronized/volatile, ExecutorService | ⭐⭐⭐ Rất quan trọng | 2,5 tuần |
| 9 | [IO & NIO](./09-io-nio/01-io-tong-quan.md) | Byte/char stream, buffer, NIO | ⭐ Thỉnh thoảng | 4 ngày |
| 10 | [Date & Time](./10-date-time/01-legacy-vs-java-time.md) | `java.time`, múi giờ | ⭐⭐ Hay gặp khi làm thật | 2 ngày |
| 11 | [Reflection](./11-reflection/01-reflection-co-ban.md) | Reflection, dynamic proxy | ⭐⭐ Quan trọng (liên quan Spring) | 3 ngày |
| 12 | [JDBC](./12-jdbc/01-jdbc-co-ban.md) | PreparedStatement, transaction | ⭐⭐ Quan trọng | 3 ngày |
| 13 | [Regex, Logging, JSON](./13-khac/01-regex.md) | Công cụ dùng hằng ngày | ⭐ Thỉnh thoảng | 3 ngày |

Thời gian trên đã gồm phần thực hành, khoảng 25–45 phút mỗi bài.

Nếu thời gian gấp, ưu tiên các phần ⭐⭐⭐ trước: **1 → 2 → 3 → 4 → 6 → 7 → 8**.

## Mỗi bài được viết theo cùng một khung

1. **Câu hỏi tự hỏi**: đọc trước để biết mình cần trả lời được gì.
2. **Bản chất**: giải thích cơ chế bên dưới, không chỉ cú pháp.
3. **Code minh họa**: mọi đoạn code có hàm `main` đều đã được chạy thử với Java 21.
4. **Bẫy thường gặp**: những chỗ dễ hiểu sai hoặc trả lời sai.
5. **Tự kiểm tra**: câu hỏi có đáp án giấu sẵn, tự trả lời trước rồi mới mở ra xem.
6. **Thực hành**: ba bài tập gồm đoán kết quả, sửa lỗi và tự viết. Lời giải giấu sẵn, và bài tự viết tự báo `PASS` hoặc `FAIL`.
7. **Tóm tắt 30 giây**: câu trả lời ngắn gọn để nhớ nhanh và nói lại bằng lời của mình.

## Cách học hiệu quả

- **Đọc phần câu hỏi trước**, thử tự trả lời, rồi mới đọc bài. Chỗ nào không trả lời được chính là chỗ cần học.
- **Gõ lại code và sửa thử**: đổi một dòng, đoán kết quả trước khi chạy.
- **Làm phần "Thực hành" ngay sau khi đọc**: ghi dự đoán ra giấy trước khi chạy. Với bài tự viết, thử ít nhất 15 phút rồi mới mở gợi ý, và chỉ mở lời giải khi đã thử theo gợi ý.
- **Chưa kịp làm cả ba** thì vẫn nên làm bài 1, chỉ mất 3–5 phút.
- **Ôn lại sau 1 ngày, 3 ngày và 1 tuần**: trả lời lại phần "Tự kiểm tra", và tự viết lại bài tập 3 mà không nhìn lời giải.
- **Nói thành tiếng phần "Tóm tắt 30 giây"** như đang giải thích cho một người bạn.
