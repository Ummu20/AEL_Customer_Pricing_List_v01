frappe.ui.form.on("Sales Order", {

    customer: function(frm) {
        update_rates(frm);
    },

    custom_gross_weight: function(frm) {
        update_rates(frm);
    },

    custom_countrypl: function(frm) {
        update_rates(frm);
    },

    custom_totals_in_cbm: function(frm) {
        update_rates(frm);
    },

    custom_ignore_gross_weight_pricing: function(frm) {
        update_rates(frm);
    },

    custom_ignore_customer_pricing: function(frm) {
        update_rates(frm);
    }
});


frappe.ui.form.on("Sales Order Item", {

    item_code: function(frm) {
        update_rates(frm);
    },

    qty: function(frm) {
        frm.trigger("calculate_taxes_and_totals");
    }
});


function update_rates(frm) {

    // 🛑 If no customer → reset
    if (!frm.doc.customer) {
        reset_all_rates(frm);
        return;
    }

    // 🛑 Manual mode (both ignored)
    if (frm.doc.custom_ignore_gross_weight_pricing &&
        frm.doc.custom_ignore_customer_pricing) {
        return;
    }

    let gross_weight = parseFloat(frm.doc.custom_gross_weight) || 0;
    let total_cbm = frm.doc.custom_totals_in_cbm || 0;

    // 🔴 Always reset rates before recalculation
    frm.doc.items.forEach(function(row) {
        frappe.model.set_value(row.doctype, row.name, "rate", 0);
    });

    let gross_promise = Promise.resolve({message: {}});
    let pricing_promise = Promise.resolve({message: []});

    // 🔵 Call Gross only if NOT ignored
    if (!frm.doc.custom_ignore_gross_weight_pricing && gross_weight) {
        gross_promise = frappe.call({
            method: "customer_pricing.api.get_gross_weight_rates",
            args: {
                customer: frm.doc.customer,
                gross_weight: gross_weight
            }
        });
    }

    // 🟢 Call Price List only if NOT ignored
    if (!frm.doc.custom_ignore_customer_pricing &&
        frm.doc.custom_countrypl) {
        pricing_promise = frappe.call({
            method: "customer_pricing.api.get_pricing_data",
            args: {
                customer: frm.doc.customer,
                country: frm.doc.custom_countrypl
            }
        });
    }

    Promise.all([gross_promise, pricing_promise])
    .then(function(results) {

        let gross_rates = results[0].message || {};
        let pricing = results[1].message || [];

        frm.doc.items.forEach(function(row) {

            let rate = 0;

            // 🔵 Apply Gross ONLY if not ignored
            if (!frm.doc.custom_ignore_gross_weight_pricing &&
                gross_rates[row.item_code]) {

                rate = gross_rates[row.item_code];
            }

            // 🟢 Apply Price List ONLY if not ignored
            else if (!frm.doc.custom_ignore_customer_pricing) {

                pricing.forEach(function(price_row) {

                    if (price_row.item === row.item_code) {

                        if (price_row.calculation_type === "Fixed") {
                            rate = price_row.fixed_rate || 0;
                        }

                        else if (price_row.calculation_type === "Per CBM") {

                            if (total_cbm <= 1) {
                                rate = price_row.usd_min_cbm || 0;
                            } else {
                                rate = (price_row.usd_per_cbm || 0) * total_cbm;
                            }
                        }
                    }
                });
            }

            frappe.model.set_value(
                row.doctype,
                row.name,
                "rate",
                rate
            );
        });

        frm.trigger("calculate_taxes_and_totals");
    });
}


function reset_all_rates(frm) {

    frm.doc.items.forEach(function(row) {
        frappe.model.set_value(
            row.doctype,
            row.name,
            "rate",
            0
        );
    });

    frm.trigger("calculate_taxes_and_totals");
}