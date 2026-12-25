---
title: Procedural macros
lead: Derive, attribute and function-like macros as programs that transform tokens, written with `syn` and `quote`.
minutes: 30
sources:
- The Reference, Procedural Macros <https://doc.rust-lang.org/reference/procedural-macros.html>
- syn <https://docs.rs/syn>
- quote <https://docs.rs/quote>
- Procedural Macros Workshop <https://github.com/dtolnay/proc-macro-workshop>
---
A procedural macro is a function that the compiler calls during compilation. It receives a sequence of tokens and returns another one. There are three kinds:

| Kind | Use | Signature |
|---|---|---|
| Derive | `#[derive(Name)]` | `fn(TokenStream) -> TokenStream`, result is added |
| Attribute | `#[name(args)] item` | `fn(args, item) -> TokenStream`, result replaces the item |
| Function-like | `name!(...)` | `fn(TokenStream) -> TokenStream` |

C++26 introduces reflection for comparable purposes. Before that, tools such as the Qt moc generated code outside the compiler.

## Setup

Procedural macros must be defined in a separate crate, because they have to be compiled before the crates that use them.

```toml title="Cargo.toml of the macro crate"
[lib]
proc-macro = true

[dependencies]
syn = "2"
quote = "1"
proc-macro2 = "1"
```

- `syn` parses tokens into a syntax tree.
- `quote` creates tokens from a template.
- `proc-macro2` provides the token types outside the compiler as well, which makes macros testable.

By convention, a crate `name` has a companion crate `name_derive` and re-exports its macros.

## A derive macro

The goal is `#[derive(Describe)]`, which implements a trait that lists the names of all fields. The logic is an ordinary function that converts one `TokenStream` to another. This page can execute it directly.

```rust crates=syn,quote,proc-macro2
use proc_macro2::TokenStream;
use quote::quote;
use syn::{Data, DeriveInput, Error, Fields};

fn derive_describe(input: TokenStream) -> Result<TokenStream, Error> {
    let input: DeriveInput = syn::parse2(input)?;
    let name = &input.ident;

    let Data::Struct(data) = &input.data else {
        return Err(Error::new_spanned(name, "Describe supports only structs"));
    };
    let Fields::Named(fields) = &data.fields else {
        return Err(Error::new_spanned(name, "Describe requires named fields"));
    };
    let names = fields.named.iter().map(|f| f.ident.as_ref().unwrap().to_string());

    // Keep the generic parameters and bounds of the original type.
    let (impl_generics, ty_generics, where_clause) = input.generics.split_for_impl();
    Ok(quote! {
        impl #impl_generics Describe for #name #ty_generics #where_clause {
            const FIELDS: &'static [&'static str] = &[#(#names),*];
        }
    })
}

fn main() {
    let input = quote! {
        struct Point<T> { x: T, y: T }
    };
    println!("{}", derive_describe(input).unwrap());

    let wrong = quote! { enum Empty {} };
    println!("{}", derive_describe(wrong).unwrap_err());
}
```

In the macro crate, this function is called from the entry point:

```rust show title="src/lib.rs of the macro crate"
#[proc_macro_derive(Describe)]
pub fn describe(input: proc_macro::TokenStream) -> proc_macro::TokenStream {
    derive_describe(input.into())
        .unwrap_or_else(|e| e.to_compile_error())
        .into()
}
```

`#name` in `quote!` inserts a variable, and `#(#names),*` repeats for each element of an iterator.

## Errors and spans

Each token has a **span** that refers to its position in the source code. `Error::new_spanned` uses the spans of a syntax node, so the compiler underlines the relevant code. A macro should never panic for invalid input, because the message would then refer to the macro call as a whole.

Spans also control hygiene. Identifiers from `quote!` use `Span::call_site()` and are visible to surrounding code. A derive macro should therefore use complete paths such as `::core::option::Option`, so that it works even if the user has defined a type called `Option`.

## Attributes for options

`#[proc_macro_derive(Describe, attributes(describe))]` registers a helper attribute, which users write as `#[describe(skip)]` on a field. `syn` parses it with `parse_nested_meta`. Serde uses this mechanism for `#[serde(rename = "...")]`.

```rust crates=serde,serde_json
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Item {
    display_name: String,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    price: Option<f64>,
}

fn main() {
    let item: Item = serde_json::from_str(r#"{ "displayName": "bolt", "price": 0.2 }"#).unwrap();
    println!("{item:?}");
    let free = Item { price: None, ..item };
    println!("{}", serde_json::to_string(&free).unwrap());
}
```

## Costs

- `syn` with all features increases the build time of a project noticeably. Enable only the required features.
- A procedural macro is a program without restrictions: it can read files and open network connections. Review such dependencies.
- Generated code is invisible to readers. Document what a macro generates.

Testing is possible at three levels: call the function with `quote!` as above, compare complete expansions with `macrotest`, and check error messages with `trybuild`.

:::rule
The input of a derive macro must be a valid struct, enum or union, and its output consists of additional items. The input of an attribute macro must consist of valid tokens for the item. The arguments of a function-like macro can be any balanced sequence of tokens. Macros are expanded in an unspecified order and must not depend on side effects of each other.
:::

```rust exercise crates=syn,quote,proc-macro2 title="Derive getters"
use proc_macro2::TokenStream;
use quote::quote;
use syn::{Data, DeriveInput, Error, Fields};

/// For `struct User { name: String, age: u8 }`, generates:
///
/// impl User {
///     pub fn name(&self) -> &String { &self.name }
///     pub fn age(&self) -> &u8 { &self.age }
/// }
///
/// Returns an error for anything other than a struct with named fields.
pub fn derive_getters(input: TokenStream) -> Result<TokenStream, Error> {
    let input: DeriveInput = syn::parse2(input)?;
    todo!()
}
--- hint
For each field, take `let field = &f.ident; let ty = &f.ty;` and create `quote! { pub fn #field(&self) -> &#ty { &self.#field } }`. Insert all of them with `#(#getters)*`.
--- solution
use proc_macro2::TokenStream;
use quote::quote;
use syn::{Data, DeriveInput, Error, Fields};

/// For `struct User { name: String, age: u8 }`, generates:
///
/// impl User {
///     pub fn name(&self) -> &String { &self.name }
///     pub fn age(&self) -> &u8 { &self.age }
/// }
///
/// Returns an error for anything other than a struct with named fields.
pub fn derive_getters(input: TokenStream) -> Result<TokenStream, Error> {
    let input: DeriveInput = syn::parse2(input)?;
    let name = &input.ident;
    let fields = match &input.data {
        Data::Struct(data) => match &data.fields {
            Fields::Named(fields) => &fields.named,
            _ => return Err(Error::new_spanned(name, "named fields are required")),
        },
        _ => return Err(Error::new_spanned(name, "a struct is required")),
    };
    let getters = fields.iter().map(|f| {
        let field = &f.ident;
        let ty = &f.ty;
        quote! { pub fn #field(&self) -> &#ty { &self.#field } }
    });
    let (impl_generics, ty_generics, where_clause) = input.generics.split_for_impl();
    Ok(quote! {
        impl #impl_generics #name #ty_generics #where_clause {
            #(#getters)*
        }
    })
}
--- tests
    #[test]
    fn generates_getters() {
        let out = derive_getters(quote! { struct User { name: String, age: u8 } }).unwrap();
        let expected = quote! {
            impl User {
                pub fn name(&self) -> &String { &self.name }
                pub fn age(&self) -> &u8 { &self.age }
            }
        };
        assert_eq!(out.to_string(), expected.to_string());
    }
    #[test]
    fn rejects_other_types() {
        assert!(derive_getters(quote! { enum E { A } }).is_err());
        assert!(derive_getters(quote! { struct T(u8); }).is_err());
    }
```

```quiz
Why must procedural macros be in a separate crate?
+ They are compiled and executed before the crates that use them
- They need a different edition
- They cannot be tested otherwise
> The compiler loads them as plug-ins.
How should a macro report invalid input?
- By calling `panic!`
+ By returning a compile error with a span
- By returning an empty token stream
> The span lets the compiler mark the relevant position in the source code.
What does the fragment specifier `tt` match? (from chapter 47)
- A type
+ One token, or one group with its content
- A sequence of tokens
> It is the most general fragment.
```
