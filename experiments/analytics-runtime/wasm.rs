mod kernel;

use std::{ptr, slice};

#[no_mangle]
pub extern "C" fn allocate(length: u32) -> *mut f64 {
    Box::into_raw(vec![0.0; length as usize].into_boxed_slice()) as *mut f64
}

#[no_mangle]
pub unsafe extern "C" fn release(pointer: *mut f64, length: u32) {
    // El host devuelve una sola vez el puntero y la longitud de allocate.
    unsafe {
        drop(Box::from_raw(ptr::slice_from_raw_parts_mut(
            pointer,
            length as usize,
        )));
    }
}

#[no_mangle]
pub unsafe extern "C" fn summarize(input: *const f64, row_count: u32, output: *mut f64) {
    // El host reserva dos celdas por fila y otras cinco celdas para la salida.
    unsafe {
        let rows = slice::from_raw_parts(input, row_count as usize * 2);
        slice::from_raw_parts_mut(output, 5).copy_from_slice(&kernel::summarize(rows));
    }
}
