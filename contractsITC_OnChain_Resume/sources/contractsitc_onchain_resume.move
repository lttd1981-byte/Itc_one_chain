module contractsitc_onchain_resume::contractsitc_onchain_resume {
    use std::string::{Self, String};
    use sui::url::{Self, Url};
    use sui::package;
    use sui::display;
    use sui::event;
    use sui::object::{Self, UID};
    use sui::transfer;
    use sui::tx_context::TxContext;

    /// The NFT object for the ITCCertificate
    /// Without the `store` ability, this NFT cannot be transferred using `public_transfer`.
    /// Since no transfer function is provided in this module, it is Soulbound.
    public struct ITCCertificate has key {
        id: UID,
        student_id: String,
        full_name: String,
        certificate_name: String,
        issue_date: String,
        image_url: Url,
    }

    /// Capability that allows the holder to mint certificates
    public struct AdminCap has key, store {
        id: UID,
    }

    public struct CertificateMintedEvent has copy, drop {
        student_id: vector<u8>,
        full_name: vector<u8>,
        certificate_name: vector<u8>,
        issue_date: vector<u8>,
        recipient: address,
    }

    /// One-Time-Witness for the module
    public struct CONTRACTSITC_ONCHAIN_RESUME has drop {}

    fun init(otw: CONTRACTSITC_ONCHAIN_RESUME, ctx: &mut TxContext) {
        let keys = vector[
            string::utf8(b"name"),
            string::utf8(b"description"),
            string::utf8(b"image_url"),
            string::utf8(b"project_url"),
            string::utf8(b"student_id"),
            string::utf8(b"full_name"),
            string::utf8(b"issue_date"),
        ];

        let values = vector[
            string::utf8(b"{certificate_name}"),
            string::utf8(b"Official Certificate from ITC On-Chain Resume"),
            string::utf8(b"{image_url}"),
            string::utf8(b"https://itc-onchain-resume.vercel.app"),
            string::utf8(b"{student_id}"),
            string::utf8(b"{full_name}"),
            string::utf8(b"{issue_date}"),
        ];

        let publisher = package::claim(otw, ctx);
        let mut display = display::new_with_fields<ITCCertificate>(
            &publisher, keys, values, ctx
        );
        display::update_version(&mut display);

        transfer::public_transfer(publisher, ctx.sender());
        transfer::public_transfer(display, ctx.sender());

        let admin_cap = AdminCap {
            id: object::new(ctx),
        };
        transfer::public_transfer(admin_cap, ctx.sender());
    }

    #[test_only]
    public fun init_for_testing(ctx: &mut TxContext) {
        init(CONTRACTSITC_ONCHAIN_RESUME {}, ctx)
    }

    /// Mint a new certificate and send it to the recipient.
    /// Only accessible by the admin (holder of AdminCap).
    entry fun mint_certificate(
        _: &AdminCap,
        student_id: vector<u8>,
        full_name: vector<u8>,
        certificate_name: vector<u8>,
        issue_date: vector<u8>,
        image_url: vector<u8>,
        recipient: address,
        ctx: &mut TxContext,
    ) {
        event::emit(CertificateMintedEvent {
            student_id,
            full_name,
            certificate_name,
            issue_date,
            recipient,
        });

        let nft = ITCCertificate {
            id: object::new(ctx),
            student_id: string::utf8(student_id),
            full_name: string::utf8(full_name),
            certificate_name: string::utf8(certificate_name),
            issue_date: string::utf8(issue_date),
            image_url: url::new_unsafe_from_bytes(image_url),
        };

        // Transfer the NFT to the recipient address. 
        // Once transferred, it cannot be moved again as the object lacks 'store' ability.
        transfer::transfer(nft, recipient);
    }

    /// Getter for certificate info
    public fun get_student_id(nft: &ITCCertificate): &String {
        &nft.student_id
    }

    public fun get_full_name(nft: &ITCCertificate): &String {
        &nft.full_name
    }

    public fun get_certificate_name(nft: &ITCCertificate): &String {
        &nft.certificate_name
    }

    public fun get_issue_date(nft: &ITCCertificate): &String {
        &nft.issue_date
    }

    public fun get_image_url(nft: &ITCCertificate): &Url {
        &nft.image_url
    }
}
