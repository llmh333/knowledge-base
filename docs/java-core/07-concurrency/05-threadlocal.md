---
title: "ThreadLocal"
description: Mỗi thread một bản sao riêng của biến, cách ThreadLocal lưu dữ liệu bên trong, rò rỉ dữ liệu và bộ nhớ khi dùng với thread pool, ứng dụng trong Spring, ScopedValue.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `ThreadLocal` là gì? Dùng trong trường hợp nào?
- Dùng `ThreadLocal` với thread pool có vấn đề gì?
- Spring dùng `ThreadLocal` ở đâu?

## Bản chất: mỗi thread một bản riêng

`ThreadLocal<T>` cho phép mỗi thread có **bản sao riêng** của một biến. Thread A đặt giá trị gì thì chỉ thread A đọc được. Vì không chia sẻ, nên không cần đồng bộ.

**Bên trong:** dữ liệu không nằm trong object `ThreadLocal`, mà nằm trong **chính object `Thread`**. Mỗi `Thread` có một map riêng (`ThreadLocalMap`), với key là object `ThreadLocal` và value là giá trị của thread đó. `threadLocal.get()` thực chất là "lấy map của thread hiện tại, tra theo key là `threadLocal` này".

## Các trường hợp dùng

- **Lưu ngữ cảnh của request** để không phải truyền qua mọi tầng method: user đang đăng nhập, request id để ghi log, tenant id.
- **Object không thread-safe nhưng tốn chi phí tạo**: ví dụ `SimpleDateFormat` (nay nên dùng `DateTimeFormatter`, vốn đã immutable và thread-safe).
- **Spring dùng rất nhiều**: `SecurityContextHolder` (user hiện tại), `TransactionSynchronizationManager` (transaction và connection hiện tại gắn với thread), `RequestContextHolder`, MDC của logging (`MDC.put("requestId", ...)`).

```java title="ThreadLocalDemo.java"
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class ThreadLocalDemo {
    // Ngữ cảnh người dùng của request hiện tại
    static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();
    // Giá trị khởi tạo riêng cho từng thread
    static final ThreadLocal<StringBuilder> BUFFER = ThreadLocal.withInitial(StringBuilder::new);

    static void handleRequest(String user, boolean cleanUp) {
        CURRENT_USER.set(user);
        try {
            service();                 // không cần truyền user làm tham số
        } finally {
            if (cleanUp) CURRENT_USER.remove();  // LUÔN dọn dẹp khi dùng thread pool
        }
    }

    static void service() {
        System.out.println(Thread.currentThread().getName() + " xử lý cho " + CURRENT_USER.get());
    }

    public static void main(String[] args) throws InterruptedException {
        // Pool chỉ có 1 thread để thấy rõ thread được dùng lại
        ExecutorService pool = Executors.newSingleThreadExecutor();

        pool.submit(() -> handleRequest("an", false));          // QUÊN remove
        pool.submit(() -> System.out.println("request sau thấy user: " + CURRENT_USER.get())); // "an": rò rỉ!

        pool.submit(() -> handleRequest("bình", true));         // có remove
        pool.submit(() -> System.out.println("request sau thấy user: " + CURRENT_USER.get())); // null

        pool.submit(() -> System.out.println("buffer: " + BUFFER.get().append("x")));
        pool.shutdown();
        pool.awaitTermination(5, TimeUnit.SECONDS);
    }
}
```

:::caution[Bẫy phỏng vấn: ThreadLocal với thread pool]
Thread trong pool **không bao giờ chết**, mà được dùng lại cho request tiếp theo. Nếu không gọi `remove()`:
- **Rò rỉ dữ liệu**: request sau (có thể của người dùng khác) đọc phải thông tin của request trước. Với dữ liệu xác thực, đây là lỗi bảo mật nghiêm trọng.
- **Rò rỉ bộ nhớ**: value bị thread giữ lại mãi. Key trong `ThreadLocalMap` là weak reference, nhưng **value là strong reference**, nên không được giải phóng khi thread còn sống.

Luôn đặt `remove()` trong `finally`. Các framework như Spring làm việc này giúp bạn với các `ThreadLocal` của chúng (ví dụ `SecurityContextHolder` được dọn sau mỗi request).
:::

## InheritableThreadLocal

`InheritableThreadLocal` copy giá trị từ thread cha sang thread con **lúc thread con được tạo**. Nhưng với thread pool, thread được tạo một lần rồi dùng lại, nên giá trị copy được sẽ cũ, không đáng tin. Khi chuyển việc sang thread khác (ví dụ `@Async`), cần chủ động truyền ngữ cảnh (Spring có `TaskDecorator` cho việc này).

## Virtual thread và ScopedValue

`ThreadLocal` vẫn chạy với virtual thread, nhưng vì có thể có hàng triệu virtual thread, mỗi cái giữ một bản sao sẽ tốn bộ nhớ. Java đang phát triển **`ScopedValue`** (preview từ Java 21) để thay thế cho trường hợp "truyền ngữ cảnh xuống các method được gọi": giá trị immutable, chỉ tồn tại trong một phạm vi, và tự biến mất khi ra khỏi phạm vi đó, nên không cần `remove()`.

## Tự kiểm tra

<details>
<summary>ThreadLocal có giải quyết được race condition trên một object dùng chung không?</summary>

Không. `ThreadLocal` tránh race condition bằng cách **không chia sẻ**: mỗi thread có object riêng. Nếu bạn đặt **cùng một object** vào `ThreadLocal` của nhiều thread, các thread vẫn dùng chung object đó và vẫn có race condition.
</details>

<details>
<summary>Trong Spring, đánh dấu một method là @Async thì code bên trong có đọc được SecurityContextHolder.getContext() của request gốc không?</summary>

Mặc định là không, vì `@Async` chạy trên thread khác, mà ngữ cảnh bảo mật nằm trong `ThreadLocal` của thread xử lý request. Cần cấu hình truyền ngữ cảnh (ví dụ `DelegatingSecurityContextAsyncTaskExecutor` hoặc chế độ `MODE_INHERITABLETHREADLOCAL`).
</details>

## Tóm tắt 30 giây

> `ThreadLocal` cho mỗi thread một bản sao riêng của biến. Dữ liệu thực ra nằm trong map của chính object `Thread`. Dùng để lưu ngữ cảnh request (user, transaction, request id cho log), và Spring dùng nó cho `SecurityContextHolder` và quản lý transaction. Với thread pool, thread được dùng lại, nên phải gọi `remove()` trong `finally` để tránh rò rỉ dữ liệu sang request khác và rò rỉ bộ nhớ.

## Nguồn tham khảo

- [Jenkov: Java ThreadLocal](https://jenkov.com/tutorials/java-concurrency/threadlocal.html)
