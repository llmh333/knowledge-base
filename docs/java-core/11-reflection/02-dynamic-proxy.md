---
title: "Dynamic proxy"
description: Proxy pattern, tạo dynamic proxy với Proxy.newProxyInstance và InvocationHandler, tự viết @Transactional tối giản, JDK proxy và CGLIB, bẫy self-invocation của Spring @Transactional.
tags: [reflection, spring]
---

## Câu hỏi tự hỏi

- Dynamic proxy là gì? Spring dùng nó ở đâu?
- JDK dynamic proxy và CGLIB proxy khác nhau thế nào?
- Tại sao gọi một method `@Transactional` từ method khác **trong cùng class** thì transaction không hoạt động?
- Tại sao `@Transactional` trên method `private` không có tác dụng?

## Bản chất: một object "đứng thay" object thật

**Proxy** là một object có **cùng interface** với object thật, nhận mọi lời gọi thay cho object thật, làm thêm việc gì đó **trước và sau**, rồi chuyển lời gọi cho object thật.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy của OrderService
  participant S as OrderService thật
  C->>P: placeOrder()
  P->>P: mở transaction
  P->>S: placeOrder()
  S-->>P: kết quả / exception
  P->>P: commit hoặc rollback
  P-->>C: kết quả
```

Viết proxy bằng tay cho từng class thì rất mệt. **Dynamic proxy** tạo class proxy **lúc chạy**, cho một interface bất kỳ. Mọi lời gọi method trên proxy đều đi vào **một chỗ duy nhất**: method `invoke` của `InvocationHandler`.

## JDK dynamic proxy

```java
Object proxy = Proxy.newProxyInstance(
        classLoader,                         // class loader để nạp class proxy được sinh ra
        new Class<?>[] { OrderService.class },  // các interface proxy sẽ cài đặt
        handler);                            // InvocationHandler: xử lý MỌI lời gọi

interface InvocationHandler {
    Object invoke(Object proxy, Method method, Object[] args) throws Throwable;
}
```

## Ví dụ: tự viết @Transactional và đo thời gian

```java title="DynamicProxyDemo.java"
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;

public class DynamicProxyDemo {
    @Retention(RetentionPolicy.RUNTIME)
    @Target(ElementType.METHOD)
    @interface Transactional { }

    interface OrderService {
        @Transactional void placeOrder(String item);
        String findOrder(long id);
        @Transactional void placeTwoOrders();
    }

    static class OrderServiceImpl implements OrderService {
        public void placeOrder(String item) {
            if (item.isBlank()) throw new IllegalArgumentException("thiếu tên sản phẩm");
            System.out.println("    lưu đơn: " + item);
        }
        public String findOrder(long id) { return "đơn #" + id; }
        public void placeTwoOrders() {
            placeOrder("sách");        // this.placeOrder(): gọi THẲNG object thật, KHÔNG qua proxy
            placeOrder("bút");
        }
    }

    // Một handler dùng cho MỌI interface: đây là ý tưởng của AOP
    static class TransactionHandler implements InvocationHandler {
        private final Object target;
        TransactionHandler(Object target) { this.target = target; }

        @Override
        public Object invoke(Object proxy, Method method, Object[] args) throws Throwable {
            boolean tx = method.isAnnotationPresent(Transactional.class);
            long start = System.nanoTime();
            if (tx) System.out.println("  [proxy] BEGIN transaction cho " + method.getName());
            try {
                Object result = method.invoke(target, args);      // chuyển lời gọi cho object thật
                if (tx) System.out.println("  [proxy] COMMIT");
                return result;
            } catch (InvocationTargetException e) {
                if (tx) System.out.println("  [proxy] ROLLBACK vì " + e.getCause().getMessage());
                throw e.getCause();                               // ném lại exception gốc
            } finally {
                System.out.printf("  [proxy] %s mất %d µs%n", method.getName(), (System.nanoTime() - start) / 1000);
            }
        }
    }

    @SuppressWarnings("unchecked")
    static <T> T withTransaction(T target, Class<T> iface) {
        return (T) Proxy.newProxyInstance(iface.getClassLoader(), new Class<?>[]{iface}, new TransactionHandler(target));
    }

    public static void main(String[] args) {
        OrderService service = withTransaction(new OrderServiceImpl(), OrderService.class);
        System.out.println("class của proxy: " + service.getClass().getSimpleName());   // $Proxy0...

        System.out.println("1) gọi method có @Transactional:");
        service.placeOrder("laptop");

        System.out.println("2) method không có @Transactional:");
        System.out.println("    " + service.findOrder(42));

        System.out.println("3) exception thì rollback:");
        try {
            service.placeOrder(" ");
        } catch (IllegalArgumentException e) {
            System.out.println("    controller nhận lỗi: " + e.getMessage());
        }

        System.out.println("4) self-invocation: placeOrder bên trong KHÔNG đi qua proxy:");
        service.placeTwoOrders();   // chỉ có 1 BEGIN cho placeTwoOrders, không có cho từng placeOrder
    }
}
```

Lưu ý ở trường hợp 4: `placeTwoOrders` gọi `placeOrder` qua `this`, mà `this` là **object thật** chứ không phải proxy, nên proxy không hề biết có lời gọi đó.

## JDK proxy và CGLIB

JDK dynamic proxy chỉ tạo được proxy cho **interface**. Muốn proxy một **class** không có interface, phải tạo một **lớp con** lúc chạy, bằng thư viện sinh bytecode như **CGLIB** hoặc **ByteBuddy**.

| | JDK dynamic proxy | CGLIB / ByteBuddy |
|---|---|---|
| Cách làm | Cài đặt interface | **Kế thừa** class (tạo lớp con) |
| Yêu cầu | Phải có interface | Class và method **không được `final`** |
| Proxy được | Method của interface | Method `public`/`protected` không `final`, không `static` |
| Spring dùng khi | Bean có interface và cấu hình dùng JDK proxy | **Mặc định trong Spring Boot 2+** (`proxyTargetClass = true`) |

Đây là lý do một số framework yêu cầu class không `final`.

## Spring dùng proxy ở đâu?

- `@Transactional`: mở transaction, commit hoặc rollback.
- `@Cacheable`: kiểm tra cache trước khi gọi method thật.
- `@Async`: chuyển lời gọi sang thread khác.
- `@PreAuthorize`: kiểm tra quyền trước khi gọi.
- Spring Data JPA: bạn chỉ viết **interface** `UserRepository extends JpaRepository`, và Spring tạo một JDK dynamic proxy cài đặt interface đó.
- Hibernate: lazy loading dùng proxy của entity, chỉ truy vấn database khi bạn thật sự truy cập dữ liệu.

:::caution[Bẫy thường gặp: self-invocation]
Vì `@Transactional` hoạt động **nhờ proxy**, mọi cách gọi không đi qua proxy đều **mất transaction**:

1. **Gọi method trong cùng class** (`this.placeOrder()`): đi thẳng vào object thật, như trường hợp 4 ở trên. Đây là lỗi kinh điển.
2. **Method `private`** (và với CGLIB là cả method `final`): proxy là lớp con nên không override được, annotation bị bỏ qua.
3. **Object tự tạo bằng `new`**, không lấy từ Spring container: không có proxy nào cả.

Cách sửa thường dùng: tách method cần transaction sang một bean khác rồi inject vào. Hoặc tự inject chính bean đó (`@Lazy` self-injection), hoặc dùng `TransactionTemplate`.
:::

## Tự kiểm tra

<details>
<summary>Một exception được ném ra trong method thật. Nếu InvocationHandler chỉ viết throw e (với e là InvocationTargetException), bên gọi sẽ nhận được exception gì?</summary>

Bên gọi nhận được `UndeclaredThrowableException` (nếu exception đó không được interface khai báo), bọc ngoài `InvocationTargetException`, và exception thật nằm sâu bên trong. Handler nên ném lại `e.getCause()` để bên gọi nhận đúng exception gốc, như trong demo.
</details>

<details>
<summary>Gọi service.getClass() trên một bean @Service có @Transactional trong Spring Boot thường in ra gì?</summary>

Một tên dạng `OrderService$$SpringCGLIB$$0` (hoặc `$$EnhancerBySpringCGLIB$$` ở bản cũ): đó là lớp con do CGLIB sinh ra, không phải class bạn viết. Đây là dấu hiệu bean đang được bọc bởi proxy.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ProxyPredict.java"
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class ProxyPredict {
    interface Greeter {
        String hello(String name);
        default String bye() { return "tạm biệt"; }
    }
    static class RealGreeter implements Greeter {
        public String hello(String name) { return "chào " + name; }
        @Override public String toString() { return "RealGreeter"; }
    }

    public static void main(String[] args) {
        RealGreeter real = new RealGreeter();
        InvocationHandler handler = (proxy, method, a) -> {
            System.out.print("[" + method.getName() + "] ");
            return method.invoke(real, a);
        };
        Greeter g = (Greeter) Proxy.newProxyInstance(Greeter.class.getClassLoader(), new Class<?>[]{Greeter.class}, handler);
        System.out.println(g.hello("An"));                              // (1)
        System.out.println(g.bye());                                    // (2)
        System.out.println(g);                                          // (3)
        System.out.println(g.equals(g));                                // (4)
        System.out.println(Proxy.isProxyClass(g.getClass()));           // (5)
        System.out.println((Object) g instanceof RealGreeter);          // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[hello] chào An
[bye] tạm biệt
[toString] RealGreeter
[equals] false
true
false
```

- (2) Method `default` cũng đi qua handler.
- (3) `println` gọi `toString()`, và `toString`, `equals`, `hashCode` đều đi qua handler. In proxy ra log thì thấy tên của object thật, dễ nhầm.
- (4) Handler gọi `real.equals(g)`, mà `real` không phải `g`, nên proxy **không bằng chính nó**. Handler thật cần xử lý riêng `equals`.
- (5) `getClass()` là method `final`, không đi qua handler.
- (6) Proxy chỉ implement interface, không phải lớp con của class thật. Ép kiểu sang `RealGreeter` sẽ ném `ClassCastException`.
</details>

### 2. Sửa lỗi

Gọi trực tiếp thì bắt được `IllegalArgumentException`. Gọi qua proxy thì không bắt được nữa.

```java title="LostException.java"
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class LostException {
    interface Shop { void order(int quantity); }

    static Shop logged(Shop target) {
        InvocationHandler handler = (proxy, method, args) -> {
            return method.invoke(target, args);
        };
        return (Shop) Proxy.newProxyInstance(Shop.class.getClassLoader(), new Class<?>[]{Shop.class}, handler);
    }

    public static void main(String[] args) {
        Shop shop = logged(q -> { if (q <= 0) throw new IllegalArgumentException("số lượng phải dương"); });
        try {
            shop.order(0);
        } catch (IllegalArgumentException e) {
            System.out.println("Báo cho khách: " + e.getMessage());
        } catch (RuntimeException e) {
            System.out.println("Lỗi không rõ: " + e.getClass().getSimpleName());
        }
    }
}
```

<details>
<summary>Lời giải</summary>

`method.invoke` bọc exception trong `InvocationTargetException`, một checked exception mà `order` không khai báo. Proxy không được phép ném nó ra nên bọc thêm lần nữa thành `UndeclaredThrowableException`. Proxy tốt phải trong suốt: luôn gỡ ra và ném lại exception gốc.

```java
import java.lang.reflect.InvocationTargetException;

try {
    return method.invoke(target, args);
} catch (InvocationTargetException e) {
    throw e.getCause();
}
```
</details>

### 3. Tự viết

Viết `cached`: tạo proxy cho **bất kỳ** interface nào, method có `@Cached` chỉ gọi object thật một lần cho mỗi bộ tham số.

```java title="CachedProxy.java"
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class CachedProxy {
    @Retention(RetentionPolicy.RUNTIME)
    @interface Cached { }

    interface PriceService {
        @Cached int price(String product);
        @Cached int price(String product, int quantity);
        int stock(String product);
    }

    static class SlowPriceService implements PriceService {
        int calls = 0;
        public int price(String product) { return price(product, 1); }
        public int price(String product, int quantity) {
            calls++;
            if (product.isEmpty()) throw new IllegalArgumentException("thiếu tên");
            return product.length() * 100 * quantity;
        }
        public int stock(String product) { calls++; return 5; }
    }

    static <T> T cached(T target, Class<T> type) {
        return target;    // TODO
    }

    static Object call(Object target, Method method, Object[] args) throws Throwable {
        try {
            return method.invoke(target, args);
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }

    static String error(PriceService s) {
        try {
            s.price("");
            return "không lỗi";
        } catch (IllegalArgumentException e) {
            return e.getMessage();
        }
    }

    public static void main(String[] args) {
        SlowPriceService real = new SlowPriceService();
        PriceService s = cached(real, PriceService.class);
        check("kết quả lần đầu", 300, s.price("bút"));
        check("kết quả lần hai", 300, s.price("bút"));
        check("chỉ gọi thật một lần", 1, real.calls);
        check("tham số khác", 200, s.price("vở"));
        check("method trùng tên, khác tham số", 900, s.price("bút", 3));
        check("ba lần gọi thật", 3, real.calls);
        s.stock("bút");
        s.stock("bút");
        check("không có @Cached thì luôn gọi thật", 5, real.calls);
        check("lỗi được ném nguyên vẹn", "thiếu tên", error(s));
        error(s);
        check("lỗi không bị lưu vào cache", 7, real.calls);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Key của cache phải gồm cả `method` lẫn danh sách tham số, vì có thể overload.
- Mảng không có `equals` theo nội dung. Đổi `args` thành `List` bằng `Arrays.asList`.
- `args` là `null` khi method không có tham số.
</details>

<details>
<summary>Lời giải</summary>

`@Cacheable` của Spring hoạt động theo cách này, và cũng chịu cùng giới hạn: gọi method trong cùng class thì không qua proxy. Trong `SlowPriceService`, `price(product)` gọi `price(product, 1)` mà kết quả của lời gọi bên trong không được lưu.

```java
Map<List<Object>, Object> cache = new HashMap<>();
Object proxy = Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (p, method, args) -> {
    if (!method.isAnnotationPresent(Cached.class)) return call(target, method, args);
    List<Object> key = Arrays.asList(method, args == null ? List.of() : Arrays.asList(args));
    if (!cache.containsKey(key)) cache.put(key, call(target, method, args));
    return cache.get(key);
});
return type.cast(proxy);
```
</details>

## Tóm tắt 30 giây

> Proxy là object cùng kiểu đứng thay object thật, làm thêm việc trước và sau mỗi lời gọi. JDK dynamic proxy dùng `Proxy.newProxyInstance` và `InvocationHandler` để tạo proxy cho interface lúc chạy. Muốn proxy class thì dùng CGLIB hoặc ByteBuddy để tạo lớp con, nên class và method không được `final`. Spring dùng proxy cho `@Transactional`, `@Cacheable`, `@Async` và Spring Data repository. Vì vậy gọi method trong cùng class, method `private`, hay object tạo bằng `new` đều không đi qua proxy, và annotation mất tác dụng.

## Nguồn tham khảo

- [Jenkov: Java Reflection - Dynamic Proxies](https://jenkov.com/tutorials/java-reflection/dynamic-proxies.html)
